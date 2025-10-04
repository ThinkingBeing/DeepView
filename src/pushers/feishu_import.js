const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');
const FeishuMarkdownConverter = require('./feishu_convert');

/**
 * 飞书文档导入器
 * 使用飞书官方API将Markdown文档导入到飞书并挂载到知识库
 */
class FeishuImporter {
    constructor(config) {
        this.appId = config.app_id;
        this.appSecret = config.app_secret;
        this.baseUrl = config.base_url || 'https://open.feishu.cn/open-apis';
        this.tenantAccessToken = null;
        this.converter = new FeishuMarkdownConverter();
    }

    /**
     * 获取访问令牌（兼容测试接口）
     */
    async getAccessToken() {
        return await this.getTenantAccessToken();
    }

    /**
     * 提取文件标题
     * @param {string} content - 文件内容
     * @returns {string} 标题
     */
    extractTitle(content) {
        const lines = content.split('\n');
        for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed.startsWith('# ')) {
                return trimmed.substring(2).trim();
            }
        }
        return '未命名文档';
    }

    /**
     * 获取租户访问令牌
     */
    async getTenantAccessToken() {
        try {
            const response = await axios.post(`${this.baseUrl}/auth/v3/tenant_access_token/internal`, {
                app_id: this.appId,
                app_secret: this.appSecret
            });

            if (response.data.code === 0) {
                this.tenantAccessToken = response.data.tenant_access_token;
                console.log('✅ 成功获取飞书访问令牌');
                return this.tenantAccessToken;
            } else {
                throw new Error(`获取访问令牌失败: ${response.data.msg}`);
            }
        } catch (error) {
            console.error('❌ 获取飞书访问令牌失败:', error.message);
            throw error;
        }
    }

    /**
     * 通过邮箱或手机号获取用户ID
     */
    async getUserIdByEmailOrMobile(email = null, mobile = null) {
        try {
            if (!this.tenantAccessToken) {
                await this.getTenantAccessToken();
            }

            const payload = {
                include_resigned: false
            };

            if (email) {
                payload.emails = [email];
            } else if (mobile) {
                payload.mobiles = [mobile];
            } else {
                throw new Error('必须提供邮箱或手机号');
            }

            console.log('🔍 获取用户ID请求参数:', JSON.stringify(payload, null, 2));

            const response = await axios.post(`${this.baseUrl}/contact/v3/users/batch_get_id?user_id_type=open_id`, payload, {
                headers: {
                    'Authorization': `Bearer ${this.tenantAccessToken}`,
                    'Content-Type': 'application/json'
                }
            });

            console.log('📋 获取用户ID响应:', JSON.stringify(response.data, null, 2));

            if (response.data.code === 0 && response.data.data.user_list.length > 0) {
                const userId = response.data.data.user_list[0].user_id;
                console.log(`✅ 获取用户ID成功: ${userId}`);
                return userId;
            } else {
                throw new Error(`获取用户ID失败: ${response.data.msg || '用户不存在'}`);
            }
        } catch (error) {
            console.error('❌ 获取用户ID失败:', error.message);
            if (error.response) {
                console.error('错误响应:', JSON.stringify(error.response.data, null, 2));
            }
            throw error;
        }
    }

    /**
     * 添加文档协作者
     */
    async addDocumentCollaborator(documentId, userId, permission = 'full_access') {
        try {
            if (!this.tenantAccessToken) {
                await this.getTenantAccessToken();
            }

            const payload = {
                member_id: userId,
                member_type: 'openid',
                perm: permission, // full_access, edit, view
                type: 'user'
            };

            const response = await axios.post(`${this.baseUrl}/drive/v1/permissions/${documentId}/members?need_notification=true&type=docx`, payload, {
                headers: {
                    'Authorization': `Bearer ${this.tenantAccessToken}`,
                    'Content-Type': 'application/json'
                }
            });

            if (response.data.code === 0) {
                console.log(`✅ 成功添加协作者权限: ${permission}`);
                return response.data.data;
            } else {
                throw new Error(`添加协作者失败: ${response.data.msg}`);
            }
        } catch (error) {
            console.error('❌ 添加协作者失败:', error.message);
            if (error.response) {
                console.error('错误响应:', error.response.data);
            }
            throw error;
        }
    }
    async createDocument(title, folderId = null) {
        try {
            if (!this.tenantAccessToken) {
                await this.getTenantAccessToken();
            }

            const payload = {
                title: title
            };

            if (folderId) {
                payload.folder_token = folderId;
            }

            console.log('🔍 创建文档请求参数:', JSON.stringify(payload, null, 2));

            const response = await axios.post(`${this.baseUrl}/docx/v1/documents`, payload, {
                headers: {
                    'Authorization': `Bearer ${this.tenantAccessToken}`,
                    'Content-Type': 'application/json'
                }
            });

            console.log('🔍 创建文档响应:', JSON.stringify(response.data, null, 2));

            if (response.data.code === 0) {
                console.log(`✅ 成功创建文档: ${title}`);
                return response.data.data.document;
            } else {
                throw new Error(`创建文档失败: ${response.data.msg}`);
            }
        } catch (error) {
            console.error('❌ 创建文档失败:', error.message);
            if (error.response) {
                console.error('❌ 响应状态:', error.response.status);
                console.error('❌ 响应数据:', JSON.stringify(error.response.data, null, 2));
                console.error('❌ 请求配置:', JSON.stringify({
                    method: error.config?.method,
                    url: error.config?.url,
                    data: error.config?.data,
                    headers: error.config?.headers
                }, null, 2));
            }
            throw error;
        }
    }

    /**
     * 批量更新文档内容
     */
    async updateDocumentContent(documentId, blocks) {
        try {
            if (!this.tenantAccessToken) {
                await this.getTenantAccessToken();
            }

            console.log(`📝 开始更新文档内容，共 ${blocks.length} 个块`);

            // 过滤掉不支持的块类型
            const supportedBlocks = blocks.filter(block => {
                // 跳过DIVIDER类型的块，因为它们可能导致API错误
                if (block.block_type === 16) {
                    console.log(`⚠️ 跳过DIVIDER块（类型16），可能不被API支持`);
                    return false;
                }
                return true;
            });

            console.log(`📝 过滤后剩余 ${supportedBlocks.length} 个支持的块`);

            // 逐个插入块，避免批量API的问题
            for (let i = 0; i < supportedBlocks.length; i++) {
                const block = supportedBlocks[i];
                
                console.log(`📝 插入第 ${i + 1}/${supportedBlocks.length} 个块: ${this.converter.getBlockTypeName(block.block_type)}`);
                
                const response = await axios.post(`${this.baseUrl}/docx/v1/documents/${documentId}/blocks/${documentId}/children`, {
                    children: [block],
                    index: -1 // 插入到末尾
                }, {
                    headers: {
                        'Authorization': `Bearer ${this.tenantAccessToken}`,
                        'Content-Type': 'application/json'
                    }
                });

                if (response.data.code === 0) {
                    console.log(`✅ 第 ${i + 1} 个块插入成功`);
                } else {
                    console.error(`❌ 第 ${i + 1} 个块插入失败:`, response.data.msg);
                    throw new Error(`块插入失败: ${response.data.msg}`);
                }

                // 添加延迟避免API限流
                if (i < supportedBlocks.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                }
            }

            console.log('✅ 文档内容更新完成');
        } catch (error) {
            console.error('❌ 更新文档内容失败:', error.message);
            if (error.response) {
                console.error('错误响应:', error.response.data);
            }
            throw error;
        }
    }

    /**
     * 将云文档移动到知识库节点
     */
    async mountToWikiNode(documentId, wikiSpaceId, parentNodeToken = null) {
        try {
            if (!this.tenantAccessToken) {
                await this.getTenantAccessToken();
            }

            const payload = {
                obj_type: 'docx',
                obj_token: documentId
            };

            // 如果指定了父节点token，则添加到请求体中
            if (parentNodeToken) {
                payload.parent_wiki_token = parentNodeToken;
            }

            console.log('🔍 移动文档到知识库请求参数:', JSON.stringify(payload, null, 2));
            console.log('🔍 知识库ID:', wikiSpaceId);
            if (parentNodeToken) {
                console.log('🔍 父节点Token:', parentNodeToken);
            }

            const response = await axios.post(`${this.baseUrl}/wiki/v2/spaces/${wikiSpaceId}/nodes/move_docs_to_wiki`, payload, {
                headers: {
                    'Authorization': `Bearer ${this.tenantAccessToken}`,
                    'Content-Type': 'application/json'
                }
            });

            console.log('🔍 移动文档到知识库响应:', JSON.stringify(response.data, null, 2));

            if (response.data.code === 0) {
                console.log('✅ 成功将云文档移动到知识库');
                return response.data.data;
            } else {
                throw new Error(`移动文档到知识库失败: ${response.data.msg}`);
            }
        } catch (error) {
            console.error('❌ 移动文档到知识库失败:', error.message);
            if (error.response) {
                console.error('🔍 错误响应状态:', error.response.status);
                console.error('🔍 错误响应数据:', JSON.stringify(error.response.data, null, 2));
            }
            throw error;
        }
    }

    /**
     * 获取知识库列表
     */
    async getWikiSpaces() {
        try {
            if (!this.tenantAccessToken) {
                await this.getTenantAccessToken();
            }

            const response = await axios.get(`${this.baseUrl}/wiki/v2/spaces`, {
                headers: {
                    'Authorization': `Bearer ${this.tenantAccessToken}`
                }
            });

            if (response.data.code === 0) {
                console.log('✅ 成功获取知识库列表');
                return response.data.data.items;
            } else {
                throw new Error(`获取知识库列表失败: ${response.data.msg}`);
            }
        } catch (error) {
            console.error('❌ 获取知识库列表失败:', error.message);
            throw error;
        }
    }

    /**
     * 完整的导入流程
     */
    async importMarkdownDocument(markdownFilePath, options = {}) {
        try {
            const {
                title,
                wikiSpaceId,
                parentNodeToken,
                folderId
            } = options;

            console.log('🚀 开始导入Markdown文档到飞书...');
            
            // 1. 读取Markdown文件
            console.log('📖 读取Markdown文件...');
            const markdownContent = fs.readFileSync(markdownFilePath, 'utf-8');
            
            // 2. 转换为飞书块格式
            console.log('🔄 转换Markdown为飞书块格式...');
            const blocks = await this.converter.convertMarkdownToBlocks(markdownContent);
            console.log(`✅ 转换完成，共生成 ${blocks.length} 个块`);

            // 3. 创建文档
            const documentTitle = title || path.basename(markdownFilePath, '.md');
            console.log(`📄 创建飞书文档: ${documentTitle}`);
            const document = await this.createDocument(documentTitle, folderId);

            // 4. 更新文档内容
            console.log('📝 更新文档内容...');
            await this.updateDocumentContent(document.document_id, blocks);

            // 5. 添加用户协作者权限
            try {
                const config = require('../config');
                const feishuConfig = config.getFeishuConfig();
                
                if (feishuConfig.user_email || feishuConfig.user_mobile) {
                    console.log('👥 添加用户协作者权限...');
                    const userId = await this.getUserIdByEmailOrMobile(feishuConfig.user_email, feishuConfig.user_mobile);
                    await this.addDocumentCollaborator(document.document_id, userId, 'full_access');
                    console.log('✅ 用户协作者权限添加成功');
                } else {
                    console.log('⚠️ 未配置用户邮箱或手机号，跳过添加协作者权限');
                }
            } catch (error) {
                console.warn('⚠️ 添加协作者权限失败，但文档创建成功:', error.message);
            }

            // 6. 挂载到知识库（如果指定了知识库）
            let wikiNode = null;
            if (wikiSpaceId) {
                console.log('🔗 挂载文档到知识库...');
                wikiNode = await this.mountToWikiNode(document.document_id, wikiSpaceId, parentNodeToken);
            }

            // 7. 返回结果
            const result = {
                success: true,
                document: document,
                wikiNode: wikiNode,
                documentUrl: `https://feishu.cn/docx/${document.document_id}`,
                blocksCount: blocks.length,
                message: '文档导入成功'
            };

            console.log('🎉 Markdown文档导入完成!');
            console.log(`📄 文档链接: ${result.documentUrl}`);
            
            return result;

        } catch (error) {
            console.error('❌ 导入过程中发生错误:', error.message);
            return {
                success: false,
                error: error.message,
                message: '文档导入失败'
            };
        }
    }

    /**
     * 批量导入多个Markdown文档
     */
    async batchImportMarkdownDocuments(markdownFiles, options = {}) {
        const results = [];
        
        for (const filePath of markdownFiles) {
            console.log(`\n📁 处理文件: ${filePath}`);
            const result = await this.importMarkdownDocument(filePath, options);
            results.push({
                filePath: filePath,
                ...result
            });
            
            // 添加延迟避免API限流
            await new Promise(resolve => setTimeout(resolve, 2000));
        }
        
        return results;
    }
}

module.exports = FeishuImporter;