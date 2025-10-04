const chalk = require('chalk');
const axios = require('axios');
const config = require('../config');
const FeishuMarkdownConverter = require('./feishu_convert');

/**
 * 推送器基类
 */
class BasePusher {
  async push(content, filePath) {
    throw new Error('push方法需要在子类中实现');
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
}

/**
 * 飞书推送器
 */
class FeishuPusher extends BasePusher {
  constructor() {
    super();
    this.name = 'Feishu';
    this.converter = new FeishuMarkdownConverter();
    this.accessToken = null;
    this.tokenExpireTime = 0;
  }

  async push(content, filePath) {
    const title = this.extractTitle(content);
    
    console.log(chalk.blue('📤 推送到飞书:'));
    console.log(chalk.gray(`标题: ${title}`));
    console.log(chalk.gray(`文件: ${filePath}`));
    
    try {
      // 验证配置
      if (!config.validateFeishuConfig()) {
        console.log(chalk.yellow('⚠️  飞书配置不完整，请设置 FEISHU_APP_ID 和 FEISHU_APP_SECRET 环境变量'));
        await this.simulatePush();
        return;
      }

      // 获取访问令牌
      const token = await this.getAccessToken();
      
      // 创建文档
      const result = await this.createDocument(title, content);
      
      console.log(chalk.green('✅ 飞书推送完成'));
      console.log(chalk.gray(`文档链接: ${result.url || '暂无链接'}`));
      
      return result;
      
    } catch (error) {
      console.log(chalk.red('❌ 飞书推送失败:'), error.message);
      console.log(chalk.yellow('使用模拟推送...'));
      await this.simulatePush();
      return { success: false, error: error.message };
    }
  }

  /**
   * 创建云文档（当没有配置知识库空间时的备用方案）
   * @param {string} title - 文档标题
   * @param {string} content - 文档内容
   * @param {string} token - 访问令牌
   * @returns {Object} 创建结果
   */
  async createCloudDocument(title, content, token) {
    const feishuConfig = config.getFeishuConfig();
    
    try {
      // 限制标题长度，飞书API要求标题最大长度为800字符
      const truncatedTitle = title.length > 800 ? title.substring(0, 797) + '...' : title;
      
      // 创建云文档 - 使用最简参数
      const createResponse = await axios.post(`${feishuConfig.base_url}/docx/v1/documents`, {
        title: truncatedTitle
        // 不包含folder_token，让文档创建在根目录
      }, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (createResponse.data.code !== 0) {
        throw new Error(`创建云文档失败: ${createResponse.data.msg}`);
      }

      const documentId = createResponse.data.data.document.document_id;
      
      console.log(`✅ 云文档创建成功，文档ID: ${documentId}`);
      console.log(`📄 文档链接: https://feishu.cn/docx/${documentId}`);
      
      // 简化处理：直接返回文档信息，不更新内容
      // 用户可以手动复制Markdown内容到文档中
      console.log(`📝 请手动将以下内容复制到飞书文档中：`);
      console.log('---内容开始---');
      console.log(content);
      console.log('---内容结束---');

      return {
        document_id: documentId,
        url: `https://feishu.cn/docx/${documentId}`,
        success: true
      };

    } catch (error) {
      if (error.response) {
        throw new Error(`创建云文档失败: ${error.response.status} ${error.response.data?.msg || error.response.statusText}`);
      }
      throw new Error(`创建云文档失败: ${error.message}`);
    }
  }
  
  async simulatePush() {
    return new Promise(resolve => {
      setTimeout(() => {
        console.log(chalk.green('✅ 飞书推送完成（模拟）'));
        resolve();
      }, 1000);
    });
  }

  /**
   * 获取飞书访问令牌
   * @returns {Promise<string>} access_token
   */
  async getAccessToken() {
    // 检查token是否还有效
    if (this.accessToken && Date.now() < this.tokenExpireTime) {
      return this.accessToken;
    }

    const feishuConfig = config.getFeishuConfig();
    
    try {
      console.log('正在获取飞书访问令牌...');
      console.log('请求URL:', `${feishuConfig.base_url}/auth/v3/tenant_access_token/internal`);
      console.log('App ID:', feishuConfig.app_id);
      
      const response = await axios.post(`${feishuConfig.base_url}/auth/v3/tenant_access_token/internal`, {
        app_id: feishuConfig.app_id,
        app_secret: feishuConfig.app_secret
      }, {
        headers: {
          'Content-Type': 'application/json'
        }
      });

      console.log('响应状态:', response.status);
      console.log('响应数据:', response.data);

      if (response.data.code === 0) {
        this.accessToken = response.data.tenant_access_token;
        // 设置过期时间（提前5分钟刷新）
        this.tokenExpireTime = Date.now() + (response.data.expire - 300) * 1000;
        return this.accessToken;
      } else {
        throw new Error(`获取访问令牌失败: ${response.data.msg}`);
      }
    } catch (error) {
      console.error('获取访问令牌时发生错误:', error.message);
      if (error.response) {
        console.error('错误响应状态:', error.response.status);
        console.error('错误响应数据:', error.response.data);
        throw new Error(`API请求失败: ${error.response.status} ${error.response.data?.msg || error.response.statusText}`);
      }
      throw new Error(`网络请求失败: ${error.message}`);
    }
  }

  /**
   * 创建飞书知识库文档
   * @param {string} title - 文档标题
   * @param {string} content - 文档内容
   * @returns {Promise<object>} 创建结果
   */
  async createDocument(title, content) {
    const token = await this.getAccessToken();
    const feishuConfig = config.getFeishuConfig();
    let validation = null; // 在外部声明validation变量

    try {
      // 如果没有配置知识库空间ID，则使用云文档API
      if (!feishuConfig.wiki_space_id || feishuConfig.wiki_space_id.trim() === '') {
        console.log('⚠️  未配置知识库空间ID，使用云文档API创建文档');
        return await this.createCloudDocument(title, content, token);
      }

      // 创建知识库文档
      const createResponse = await axios.post(`${feishuConfig.base_url}/wiki/v2/spaces/${feishuConfig.wiki_space_id}/nodes`, {
        obj_type: 'docx',  // 使用docx类型，doc已被弃用
        parent_node_token: feishuConfig.parent_node_token || '', // 父节点token，留空则创建在根目录
        node_type: 'origin',
        origin_node_token: '',
        title: title
      }, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (createResponse.data.code !== 0) {
        throw new Error(`创建知识库文档失败: ${createResponse.data.msg}`);
      }

      const nodeToken = createResponse.data.data.node.node_token;
      const objToken = createResponse.data.data.node.obj_token;
      
      // 使用新版文档API添加内容 - 需要指定父块ID
      try {
        // 等待文档初始化完成
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        // 首先获取文档的根块ID
        const docResponse = await axios.get(
          `${feishuConfig.base_url}/docx/v1/documents/${objToken}/blocks`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          }
        );
        
        const rootBlockId = docResponse.data.data.items[0].block_id;
        
        // 将Markdown内容转换为飞书文档格式（只调用一次）
        const blocks = await this.convertMarkdownToBlocks(content);
        
        // 🔍 验证块顺序
        console.log('🔍 验证转换后的块顺序...');
        validation = this.converter.validateBlockOrder(blocks, content);
        
        // 分批添加内容，避免一次性添加太多块导致失败
        const batchSize = 10; // 每批最多10个块
        let successCount = 0;
        
        for (let i = 0; i < blocks.length; i += batchSize) {
          const batch = blocks.slice(i, i + batchSize);
          
          try {
            // 🔍 调试：输出API请求参数
            console.log(`🔍 第${Math.floor(i/batchSize) + 1}批API请求参数:`);
            console.log(`   URL: ${feishuConfig.base_url}/docx/v1/documents/${objToken}/blocks/${rootBlockId}/children`);
            console.log(`   批次大小: ${batch.length}`);
            console.log(`   索引: ${successCount}`);
            console.log(`   第一个块示例:`, JSON.stringify(batch[0], null, 2));
            
            const updateResponse = await axios.post(
              `${feishuConfig.base_url}/docx/v1/documents/${objToken}/blocks/${rootBlockId}/children?document_revision_id=-1`,
              {
                children: batch,
                index: -1 // 使用-1表示添加到最后
              },
              {
                headers: {
                  'Authorization': `Bearer ${token}`,
                  'Content-Type': 'application/json; charset=utf-8'
                }
              }
            );

            if (updateResponse.data.code === 0) {
              successCount += batch.length;
              console.log(`✅ 成功添加第${Math.floor(i/batchSize) + 1}批内容 (${batch.length}个块)`);
            } else {
              console.warn(`⚠️  第${Math.floor(i/batchSize) + 1}批内容添加失败: ${updateResponse.data.msg}`);
              console.warn(`   错误代码: ${updateResponse.data.code}`);
              console.warn(`   完整响应:`, JSON.stringify(updateResponse.data, null, 2));
            }
          } catch (batchError) {
            console.warn(`⚠️  第${Math.floor(i/batchSize) + 1}批内容添加失败: ${batchError.response?.data?.msg || batchError.message}`);
          }
          
          // 批次间稍作延迟，避免频率限制
          if (i + batchSize < blocks.length) {
            await new Promise(resolve => setTimeout(resolve, 500));
          }
        }
        
        if (successCount > 0) {
          console.log(`✅ 文档内容更新成功，共添加${successCount}个块`);
        } else {
          console.warn('⚠️  文档内容更新失败，但文档已创建');
        }
      } catch (updateError) {
        console.warn('⚠️  文档内容更新失败，但文档已创建');
        console.warn(`更新失败原因: ${updateError.response?.data?.msg || updateError.message}`);
        // 不抛出错误，因为文档已经创建成功
      }

      console.log(`✅ 知识库文档创建成功`);
      console.log(`📄 节点Token: ${nodeToken}`);
      console.log(`📄 对象Token: ${objToken}`);
      console.log(`📄 文档链接: https://nm0izs1ety.feishu.cn/wiki/${nodeToken}`);
      
      return {
        success: true,
        title: title,
        node_token: nodeToken,
        obj_token: objToken,
        url: `https://nm0izs1ety.feishu.cn/wiki/${nodeToken}`,
        validation: validation // 包含验证结果
      };

    } catch (error) {
      if (error.response) {
        throw new Error(`API请求失败: ${error.response.status} ${error.response.data?.msg || error.response.statusText}`);
      }
      throw new Error(`创建知识库文档失败: ${error.message}`);
    }
  }

  /**
   * 将Markdown内容转换为文档块格式（使用转换器）
   * @param {string} content - Markdown内容
   * @returns {Promise<Array>} 飞书文档块数组
   */
  async convertMarkdownToBlocks(content) {
    const token = await this.getAccessToken();
    return await this.converter.convertMarkdownToBlocks(content, token);
  }

  /**
   * 发送飞书消息
   * @param {string} message - 消息内容
   * @param {string} chatId - 群组或用户ID
   * @returns {Promise<object>} 发送结果
   */
  async sendMessage(message, chatId) {
    const token = await this.getAccessToken();
    const feishuConfig = config.getFeishuConfig();

    try {
      const response = await axios.post(`${feishuConfig.base_url}/im/v1/messages`, {
        receive_id: chatId,
        msg_type: 'text',
        content: JSON.stringify({
          text: message
        })
      }, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        params: {
          receive_id_type: 'chat_id'
        }
      });

      if (response.data.code === 0) {
        return response.data.data;
      } else {
        throw new Error(`发送消息失败: ${response.data.msg}`);
      }
    } catch (error) {
      if (error.response) {
        throw new Error(`API请求失败: ${error.response.status} ${error.response.statusText}`);
      }
      throw new Error(`发送消息失败: ${error.message}`);
    }
  }
}

module.exports = FeishuPusher;