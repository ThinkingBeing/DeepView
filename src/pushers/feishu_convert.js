const crypto = require('crypto');
const axios = require('axios');
const config = require('../config');

// 生成UUID的简单实现
function generateUUID() {
    return crypto.randomUUID();
}

/**
 * 飞书Markdown转换器
 * 将Markdown文本转换为飞书文档块结构
 * 支持官方API和自定义转换两种方式
 */
class FeishuMarkdownConverter {
    constructor() {
        // 飞书块类型枚举（根据官方API文档修正）
        this.BlockType = {
            PAGE: 1,
            TEXT: 2,
            HEADING1: 3,
            HEADING2: 4,
            HEADING3: 5,
            HEADING4: 6,
            HEADING5: 7,
            HEADING6: 8,
            HEADING7: 9,
            HEADING8: 10,
            HEADING9: 11,
            BULLET: 12,
            ORDERED: 13,
            CODE: 14,
            QUOTE: 15,
            DIVIDER: 16,
            IMAGE: 17,
            TABLE: 18,
            TABLE_CELL: 19,
            VIEW: 20,
            UNDEFINED: 21,
            TODO: 22,
            BITABLE: 23,
            CALLOUT: 24,
            CHAT_CARD: 25,
            DIAGRAM: 26,
            FILE: 27,
            GRID: 28,
            GRID_COLUMN: 29,
            IFRAME: 30,
            ISV: 31,
            MINDNOTE: 32,
            SHEET: 33,
            TABLE_MERGE_INFO: 34,
            TASK: 35,
            OKR: 36,
            OKR_OBJECTIVE: 37,
            OKR_KEY_RESULT: 38,
            OKR_PROGRESS: 39,
            ADD_ONS: 40,
            JIRA_ISSUE: 41,
            WIKI_CATALOG: 42,
            BOARD: 43,
            AGENDA: 44,
            AGENDA_ITEM: 45,
            AGENDA_ITEM_TITLE: 46,
            AGENDA_ITEM_CONTENT: 47,
            SYNCBLOCK: 48,
            REFERENCED: 49,
            QUOTE_CONTAINER: 50,
            EQUATION: 51,
            POLL: 52,
            MEETING_MINUTES: 53,
            PERFORMANCE_REVIEW: 54,
            CCV2: 55,
            PERFORMANCE_REVIEW_ASSESSMENT: 56,
            CCVX: 57
        };
    }

    /**
     * 将Markdown文本转换为飞书块数组（主入口方法）
     * 使用预计算顺序的自定义转换，确保块顺序与原始Markdown完全一致
     * @param {string} markdown - Markdown文本
     * @param {string} accessToken - 飞书访问令牌（可选，但不再使用官方API转换）
     * @returns {Promise<Array>} 飞书块数组
     */
    async convertMarkdownToBlocks(markdown, accessToken = null) {
        try {
            console.log('🎯 使用基于预计算顺序的自定义转换逻辑');
            
            // 分析Markdown结构
            const structure = this.analyzeMarkdownStructure(markdown);
            console.log(`📊 分析出 ${structure.length} 个结构化块`);
            
            // 基于结构创建飞书块
            const blocks = this.createBlocksFromStructure(structure);
            console.log(`✅ 成功创建 ${blocks.length} 个飞书块`);
            
            // 输出块类型统计
            const typeStats = {};
            blocks.forEach(block => {
                const type = this.getBlockTypeName(block.block_type);
                typeStats[type] = (typeStats[type] || 0) + 1;
            });
            
            console.log('   转换后的块数量:', blocks.length);
            console.log('   块类型统计:');
            Object.entries(typeStats).forEach(([type, count]) => {
                console.log(`     - ${type}: ${count}个`);
            });
            
            // 🔍 调试：输出前5个块的详细信息
            console.log('\n🔍 前5个块的详细信息:');
            blocks.slice(0, 5).forEach((block, index) => {
                console.log(`  ${index + 1}. 类型: ${this.getBlockTypeName(block.block_type)}`);
                console.log(`     内容: ${JSON.stringify(this.getBlockContent(block)).substring(0, 100)}...`);
            });
            
            return blocks;
        } catch (error) {
            console.error('❌ 转换失败:', error.message);
            throw error;
        }
    }

    /**
     * 分析Markdown结构，返回有序的结构化信息
     * @param {string} markdown - Markdown文本
     * @returns {Array} 结构化的块信息数组
     */
    analyzeMarkdownStructure(markdown) {
        const lines = markdown.split('\n');
        const structure = [];
        let currentIndex = 0;
        
        // 状态变量
        let inCodeBlock = false;
        let codeBlockContent = [];
        let codeBlockLanguage = '';
        let inTable = false;
        let tableRows = [];
        let currentParagraph = [];
        let inList = false;
        let listItems = [];
        let currentListType = null;
        let currentListLevel = 0;
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmedLine = line.trim();
            
            // 处理代码块
            if (trimmedLine.startsWith('```')) {
                if (inCodeBlock) {
                    // 结束代码块
                    structure.push({
                        type: 'code',
                        content: codeBlockContent.join('\n'),
                        language: codeBlockLanguage,
                        order: currentIndex++,
                        originalLine: i
                    });
                    inCodeBlock = false;
                    codeBlockContent = [];
                    codeBlockLanguage = '';
                } else {
                    // 开始代码块
                    this.flushCurrentContent(structure, currentParagraph, listItems, tableRows, currentIndex);
                    currentIndex = this.updateCurrentIndex(structure);
                    
                    inCodeBlock = true;
                    codeBlockLanguage = trimmedLine.substring(3).trim() || 'text';
                }
                continue;
            }
            
            if (inCodeBlock) {
                codeBlockContent.push(line);
                continue;
            }
            
            // 处理标题
            const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
            if (headingMatch) {
                this.flushCurrentContent(structure, currentParagraph, listItems, tableRows, currentIndex);
                currentIndex = this.updateCurrentIndex(structure);
                
                structure.push({
                    type: 'heading',
                    level: headingMatch[1].length,
                    content: headingMatch[2].trim(),
                    order: currentIndex++,
                    originalLine: i
                });
                continue;
            }
            
            // 处理分割线
            if (trimmedLine.match(/^[-*_]{3,}$/)) {
                this.flushCurrentContent(structure, currentParagraph, listItems, tableRows, currentIndex);
                currentIndex = this.updateCurrentIndex(structure);
                
                structure.push({
                    type: 'divider',
                    order: currentIndex++,
                    originalLine: i
                });
                continue;
            }
            
            // 处理表格
            if (trimmedLine.includes('|') && trimmedLine.split('|').length > 2) {
                if (!inTable) {
                    this.flushCurrentContent(structure, currentParagraph, listItems, tableRows, currentIndex);
                    currentIndex = this.updateCurrentIndex(structure);
                    inTable = true;
                }
                tableRows.push(line);
                continue;
            } else if (inTable) {
                // 表格结束
                structure.push({
                    type: 'table',
                    content: tableRows.join('\n'),
                    order: currentIndex++,
                    originalLine: i - tableRows.length
                });
                inTable = false;
                tableRows = [];
            }
            
            // 处理列表
            const listMatch = line.match(/^(\s*)([-*+]|\d+\.)\s+(.+)$/);
            if (listMatch) {
                const indent = listMatch[1].length;
                const marker = listMatch[2];
                const content = listMatch[3];
                const isOrdered = /^\d+\./.test(marker);
                const level = Math.floor(indent / 2) + 1;
                
                if (!inList || currentListType !== (isOrdered ? 'ordered' : 'bullet') || level !== currentListLevel) {
                    // 列表类型或层级改变，先处理之前的内容
                    this.flushCurrentContent(structure, currentParagraph, listItems, tableRows, currentIndex);
                    currentIndex = this.updateCurrentIndex(structure);
                    
                    inList = true;
                    currentListType = isOrdered ? 'ordered' : 'bullet';
                    currentListLevel = level;
                    listItems = [];
                }
                
                listItems.push({
                    content: content,
                    level: level,
                    type: currentListType
                });
                continue;
            } else if (inList && trimmedLine === '') {
                // 空行，继续列表
                continue;
            } else if (inList) {
                // 列表结束
                structure.push({
                    type: 'list',
                    listType: currentListType,
                    items: [...listItems],
                    order: currentIndex++,
                    originalLine: i - listItems.length
                });
                inList = false;
                listItems = [];
                currentListType = null;
                currentListLevel = 0;
            }
            
            // 处理引用
            if (trimmedLine.startsWith('>')) {
                this.flushCurrentContent(structure, currentParagraph, listItems, tableRows, currentIndex);
                currentIndex = this.updateCurrentIndex(structure);
                
                structure.push({
                    type: 'quote',
                    content: trimmedLine.substring(1).trim(),
                    order: currentIndex++,
                    originalLine: i
                });
                continue;
            }
            
            // 处理普通段落
            if (trimmedLine !== '') {
                currentParagraph.push(line);
            } else if (currentParagraph.length > 0) {
                // 空行，结束当前段落
                structure.push({
                    type: 'paragraph',
                    content: currentParagraph.join('\n'),
                    order: currentIndex++,
                    originalLine: i - currentParagraph.length
                });
                currentParagraph = [];
            }
        }
        
        // 处理最后的内容
        this.flushCurrentContent(structure, currentParagraph, listItems, tableRows, currentIndex);
        
        return structure;
    }
    
    /**
     * 清理当前内容到结构中
     */
    flushCurrentContent(structure, currentParagraph, listItems, tableRows, currentIndex) {
        if (currentParagraph.length > 0) {
            structure.push({
                type: 'paragraph',
                content: currentParagraph.join('\n'),
                order: currentIndex,
                originalLine: -1
            });
            currentParagraph.length = 0;
        }
        
        if (listItems.length > 0) {
            structure.push({
                type: 'list',
                listType: listItems[0].type,
                items: [...listItems],
                order: currentIndex,
                originalLine: -1
            });
            listItems.length = 0;
        }
        
        if (tableRows.length > 0) {
            structure.push({
                type: 'table',
                content: tableRows.join('\n'),
                order: currentIndex,
                originalLine: -1
            });
            tableRows.length = 0;
        }
    }
    
    /**
     * 更新当前索引
     */
    updateCurrentIndex(structure) {
        return structure.length > 0 ? structure[structure.length - 1].order + 1 : 0;
    }
    
    /**
     * 基于结构化信息创建飞书块
     * @param {Array} structure - 结构化的块信息数组
     * @returns {Array} 飞书块数组
     */
    createBlocksFromStructure(structure) {
        const blocks = [];
        
        for (const item of structure) {
            switch (item.type) {
                case 'heading':
                    blocks.push(this.createHeadingBlock(item.level, item.content));
                    break;
                    
                case 'paragraph':
                    blocks.push(this.createTextBlock(item.content));
                    break;
                    
                case 'code':
                    blocks.push(this.createCodeBlock(item.content, item.language));
                    break;
                    
                case 'quote':
                    blocks.push(this.createQuoteBlock(item.content));
                    break;
                    
                case 'divider':
                    blocks.push(this.createDividerBlock());
                    break;
                    
                case 'list':
                    for (const listItem of item.items) {
                        if (item.listType === 'bullet') {
                            blocks.push(this.createBulletBlock(listItem.content, listItem.level));
                        } else {
                            blocks.push(this.createOrderedBlock(listItem.content, listItem.level));
                        }
                    }
                    break;
                    
                case 'table':
                    // 表格处理比较复杂，暂时转为代码块显示
                    blocks.push(this.createCodeBlock(item.content, 'markdown'));
                    break;
                    
                default:
                    console.warn(`⚠️  未知的块类型: ${item.type}`);
                    blocks.push(this.createTextBlock(item.content || ''));
            }
        }
        
        return blocks;
    }

    /**
     * 验证块顺序是否与原始Markdown一致
     * @param {Array} blocks - 生成的飞书块数组
     * @param {string} markdown - 原始Markdown文本
     * @returns {Object} 验证结果
     */
    validateBlockOrder(blocks, markdown) {
        console.log('🔍 开始验证块顺序...');
        
        const originalStructure = this.analyzeMarkdownStructure(markdown);
        const validation = {
            isValid: true,
            totalBlocks: blocks.length,
            expectedBlocks: this.calculateExpectedBlockCount(originalStructure),
            mismatches: [],
            summary: ''
        };
        
        // 验证块数量
        if (validation.totalBlocks !== validation.expectedBlocks) {
            validation.isValid = false;
            validation.mismatches.push({
                type: 'count_mismatch',
                expected: validation.expectedBlocks,
                actual: validation.totalBlocks,
                message: `块数量不匹配：期望 ${validation.expectedBlocks}，实际 ${validation.totalBlocks}`
            });
        }
        
        // 验证块内容和顺序
        let blockIndex = 0;
        for (let i = 0; i < originalStructure.length; i++) {
            const structureItem = originalStructure[i];
            
            if (structureItem.type === 'list') {
                // 列表项会展开为多个块
                for (let j = 0; j < structureItem.items.length; j++) {
                    if (blockIndex >= blocks.length) {
                        validation.isValid = false;
                        validation.mismatches.push({
                            type: 'missing_block',
                            structureIndex: i,
                            listItemIndex: j,
                            expected: structureItem.items[j],
                            message: `缺少列表项块：${structureItem.items[j].content}`
                        });
                        continue;
                    }
                    
                    const block = blocks[blockIndex];
                    const listItem = structureItem.items[j];
                    
                    if (!this.validateListBlock(block, listItem, structureItem.listType)) {
                        validation.isValid = false;
                        validation.mismatches.push({
                            type: 'content_mismatch',
                            structureIndex: i,
                            blockIndex: blockIndex,
                            listItemIndex: j,
                            expected: listItem,
                            actual: this.getBlockSummary(block),
                            message: `列表项内容不匹配`
                        });
                    }
                    blockIndex++;
                }
            } else {
                // 单个块
                if (blockIndex >= blocks.length) {
                    validation.isValid = false;
                    validation.mismatches.push({
                        type: 'missing_block',
                        structureIndex: i,
                        expected: structureItem,
                        message: `缺少块：${structureItem.type} - ${structureItem.content || ''}`
                    });
                    continue;
                }
                
                const block = blocks[blockIndex];
                
                if (!this.validateSingleBlock(block, structureItem)) {
                    validation.isValid = false;
                    validation.mismatches.push({
                        type: 'content_mismatch',
                        structureIndex: i,
                        blockIndex: blockIndex,
                        expected: structureItem,
                        actual: this.getBlockSummary(block),
                        message: `块内容不匹配`
                    });
                }
                blockIndex++;
            }
        }
        
        // 检查是否有多余的块
        if (blockIndex < blocks.length) {
            validation.isValid = false;
            validation.mismatches.push({
                type: 'extra_blocks',
                count: blocks.length - blockIndex,
                message: `存在 ${blocks.length - blockIndex} 个多余的块`
            });
        }
        
        // 生成验证摘要
        if (validation.isValid) {
            validation.summary = `✅ 验证通过：${validation.totalBlocks} 个块的顺序和内容完全匹配`;
        } else {
            validation.summary = `❌ 验证失败：发现 ${validation.mismatches.length} 个问题`;
        }
        
        console.log(validation.summary);
        if (!validation.isValid) {
            console.log('🔍 详细问题：');
            validation.mismatches.forEach((mismatch, index) => {
                console.log(`  ${index + 1}. ${mismatch.message}`);
            });
        }
        
        return validation;
    }
    
    /**
     * 计算预期的块数量
     */
    calculateExpectedBlockCount(structure) {
        let count = 0;
        for (const item of structure) {
            if (item.type === 'list') {
                count += item.items.length;
            } else {
                count += 1;
            }
        }
        return count;
    }
    
    /**
     * 验证列表块
     */
    validateListBlock(block, listItem, listType) {
        const expectedType = listType === 'bullet' ? this.BlockType.BULLET : this.BlockType.ORDERED;
        
        if (block.block_type !== expectedType) {
            console.log(`❌ 列表块类型不匹配: 期望 ${expectedType}, 实际 ${block.block_type}`);
            return false;
        }
        
        const blockContent = this.getBlockContent(block);
        // 清理原始内容中的Markdown格式标记
        const expectedContent = this.cleanMarkdownFormatting(listItem.content.trim());
        
        console.log(`🔍 列表项验证: 期望 "${expectedContent}", 实际 "${blockContent}"`);
        
        // 更严格的内容匹配
        const contentMatch = blockContent.trim() === expectedContent || 
                           blockContent.includes(expectedContent) || 
                           expectedContent.includes(blockContent);
        
        if (!contentMatch) {
            console.log(`❌ 列表项内容不匹配: 期望 "${expectedContent}", 实际 "${blockContent}"`);
        }
        
        return contentMatch;
    }
    
    /**
     * 清理Markdown格式标记，用于验证比较
     */
    cleanMarkdownFormatting(text) {
        return text
            .replace(/\*\*([^*]+)\*\*/g, '$1')  // 粗体
            .replace(/\*([^*]+)\*/g, '$1')      // 斜体
            .replace(/`([^`]+)`/g, '$1')        // 行内代码
            .replace(/~~([^~]+)~~/g, '$1')      // 删除线
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')  // 链接
            .trim();
    }
    
    /**
     * 验证单个块
     */
    validateSingleBlock(block, structureItem) {
        // 检查块类型是否匹配
        if (!this.isBlockTypeMatching(block, structureItem)) {
            console.log(`❌ 块类型不匹配: 期望 ${structureItem.type}, 实际 ${this.getBlockTypeName(block.block_type)}`);
            return false;
        }
        
        // 获取块内容
        const blockContent = this.getBlockContent(block);
        let expectedContent = '';
        
        // 根据结构项类型获取期望内容
        switch (structureItem.type) {
            case 'heading':
                expectedContent = structureItem.content;
                break;
            case 'paragraph':
                expectedContent = structureItem.content;
                break;
            case 'code':
                expectedContent = structureItem.content;
                break;
            case 'quote':
                expectedContent = structureItem.content;
                break;
            case 'divider':
                return true; // 分割线没有内容
            default:
                expectedContent = structureItem.content || '';
        }
        
        // 清理期望内容中的Markdown格式
        const cleanExpectedContent = this.cleanMarkdownFormatting(expectedContent.trim());
        
        console.log(`🔍 块验证: 类型 ${structureItem.type}, 期望 "${cleanExpectedContent}", 实际 "${blockContent}"`);
        
        // 内容匹配检查
        const contentMatch = blockContent.trim() === cleanExpectedContent || 
                           blockContent.includes(cleanExpectedContent) || 
                           cleanExpectedContent.includes(blockContent);
        
        if (!contentMatch) {
            console.log(`❌ 块内容不匹配: 期望 "${cleanExpectedContent}", 实际 "${blockContent}"`);
        }
        
        return contentMatch;
    }
    
    /**
     * 获取块的摘要信息
     */
    getBlockSummary(block) {
        return {
            type: this.getBlockTypeName(block.block_type),
            content: this.getBlockContent(block).substring(0, 50) + '...'
        };
    }

    /**
     * 使用飞书官方Convert API转换Markdown
     * @param {string} markdown - Markdown文本
     * @param {string} accessToken - 飞书访问令牌
     * @returns {Promise<Array|null>} 飞书块数组或null
     */
    async convertWithOfficialAPI(markdown, accessToken) {
        if (!accessToken) {
            throw new Error('需要访问令牌才能使用官方API');
        }

        const feishuConfig = config.getFeishuConfig();
        
        const convertResponse = await axios.post(
            `${feishuConfig.base_url}/docx/v1/documents/blocks/convert`,
            {
                content_type: 'markdown',
                content: markdown
            },
            {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        if (convertResponse.data.code !== 0) {
            throw new Error(`官方API返回错误: ${convertResponse.data.msg}`);
        }

        const blocks = convertResponse.data.data.blocks;
        
        // 调试：输出官方API返回的块顺序
        console.log('🔍 官方API返回的块顺序:');
        blocks.forEach((block, index) => {
            const blockType = this.getBlockTypeName(block.block_type);
            const content = this.getBlockContent(block);
            console.log(`  ${index + 1}. [${blockType}] ${content.substring(0, 50)}...`);
        });
        
        // 处理块数据，移除创建子块时不需要的字段
        const processedBlocks = blocks.map((block, index) => {
            // 创建新的块对象，移除parent_id和block_id字段
            const newBlock = { ...block };
            
            // 添加原始索引用于位置权重计算
            newBlock.originalIndex = index;
            
            delete newBlock.parent_id;  // 父子关系通过API路径确定
            delete newBlock.block_id;   // 创建时会自动生成新的ID
            delete newBlock.children;   // 子块列表在创建时不需要
            
            // 处理表格块，移除只读的merge_info字段
            if (newBlock.block_type === 15 && newBlock.table && newBlock.table.merge_info) { // 表格类型
                delete newBlock.table.merge_info;
            }
            
            return newBlock;
        });

        return processedBlocks;
    }

    /**
     * 使用自定义逻辑转换Markdown（原convertMarkdownToBlocks方法）
     * @param {string} markdown - Markdown文本
     * @returns {Array} 飞书块数组
     */
    convertWithCustomLogic(markdown) {
        // 预处理：将连续的标题分隔符转换为换行符
        let processedMarkdown = markdown
            .replace(/(#{1,6})\s+/g, '\n$1 ')  // 所有标题前加换行
            .replace(/\*\*来源：\*\*/g, '\n\n**来源：**')  // 来源信息前加换行
            .replace(/\*\*启示：\*\*/g, '\n\n**启示：**')  // 启示信息前加换行
            .replace(/\*\*生成时间：\*\*/g, '\n\n**生成时间：**')  // 生成时间前加换行
            .replace(/---/g, '\n---\n')  // 分割线前后加换行
            .replace(/(\d+\.\s+)/g, '\n$1')  // 有序列表前加换行
            .replace(/(-\s+)/g, '\n$1')  // 无序列表前加换行
            .replace(/\n{3,}/g, '\n\n');  // 合并多个连续换行为两个
        
        const lines = processedMarkdown.split('\n');
        const blocks = [];
        let currentCodeBlock = null;
        let currentListItems = [];
        let currentListType = null;
        let currentListLevel = 0;
        let currentParagraph = [];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmedLine = line.trim();

            // 跳过空行，但用于分隔段落
            if (!trimmedLine) {
                this.flushCurrentParagraph(blocks, currentParagraph);
                currentParagraph = [];
                this.flushCurrentList(blocks, currentListItems, currentListType, currentListLevel);
                currentListItems = [];
                currentListType = null;
                continue;
            }

            // 处理代码块
            if (trimmedLine.startsWith('```')) {
                // 先处理累积的段落
                this.flushCurrentParagraph(blocks, currentParagraph);
                currentParagraph = [];
                
                if (currentCodeBlock) {
                    // 结束代码块
                    blocks.push(this.createCodeBlock(currentCodeBlock.content, currentCodeBlock.language));
                    currentCodeBlock = null;
                } else {
                    // 开始代码块
                    const language = trimmedLine.substring(3).trim() || 'text';
                    currentCodeBlock = {
                        language: language,
                        content: []
                    };
                }
                continue;
            }

            // 如果在代码块内
            if (currentCodeBlock) {
                currentCodeBlock.content.push(line);
                continue;
            }

            // 处理标题
            const headingMatch = trimmedLine.match(/^(#{1,6})\s+(.+)$/);
            if (headingMatch) {
                this.flushCurrentParagraph(blocks, currentParagraph);
                currentParagraph = [];
                this.flushCurrentList(blocks, currentListItems, currentListType, currentListLevel);
                currentListItems = [];
                currentListType = null;
                
                const level = headingMatch[1].length;
                const text = headingMatch[2].replace(/#+$/, '').trim(); // 移除末尾的#号
                if (text) {
                    blocks.push(this.createHeadingBlock(level, text));
                }
                continue;
            }

            // 处理无序列表
            const bulletMatch = trimmedLine.match(/^(\s*)([-*+])\s+(.+)$/);
            if (bulletMatch) {
                this.flushCurrentParagraph(blocks, currentParagraph);
                currentParagraph = [];
                
                const indent = bulletMatch[1].length;
                const content = bulletMatch[3];
                const level = Math.floor(indent / 2) + 1;
                
                if (currentListType !== 'bullet' || currentListLevel !== level) {
                    this.flushCurrentList(blocks, currentListItems, currentListType, currentListLevel);
                    currentListItems = [];
                    currentListType = 'bullet';
                    currentListLevel = level;
                }
                
                currentListItems.push(content);
                continue;
            }

            // 处理有序列表
            const orderedMatch = trimmedLine.match(/^(\s*)(\d+\.)\s+(.+)$/);
            if (orderedMatch) {
                this.flushCurrentParagraph(blocks, currentParagraph);
                currentParagraph = [];
                
                const indent = orderedMatch[1].length;
                const content = orderedMatch[3];
                const level = Math.floor(indent / 2) + 1;
                
                if (currentListType !== 'ordered' || currentListLevel !== level) {
                    this.flushCurrentList(blocks, currentListItems, currentListType, currentListLevel);
                    currentListItems = [];
                    currentListType = 'ordered';
                    currentListLevel = level;
                }
                
                currentListItems.push(content);
                continue;
            }

            // 处理引用
            if (trimmedLine.startsWith('>')) {
                this.flushCurrentParagraph(blocks, currentParagraph);
                currentParagraph = [];
                this.flushCurrentList(blocks, currentListItems, currentListType, currentListLevel);
                currentListItems = [];
                currentListType = null;
                
                const quoteContent = trimmedLine.substring(1).trim();
                if (quoteContent) {
                    blocks.push(this.createQuoteBlock(quoteContent));
                }
                continue;
            }

            // 处理分割线
            if (trimmedLine.match(/^[-*_]{3,}$/)) {
                this.flushCurrentParagraph(blocks, currentParagraph);
                currentParagraph = [];
                this.flushCurrentList(blocks, currentListItems, currentListType, currentListLevel);
                currentListItems = [];
                currentListType = null;
                
                blocks.push(this.createDividerBlock());
                continue;
            }

            // 处理普通文本行 - 累积到当前段落
            this.flushCurrentList(blocks, currentListItems, currentListType, currentListLevel);
            currentListItems = [];
            currentListType = null;
            
            currentParagraph.push(trimmedLine);
        }

        // 处理剩余的段落和列表项
        this.flushCurrentParagraph(blocks, currentParagraph);
        this.flushCurrentList(blocks, currentListItems, currentListType, currentListLevel);

        return blocks;
    }

    /**
     * 刷新当前段落到块数组
     */
    flushCurrentParagraph(blocks, currentParagraph) {
        if (currentParagraph.length > 0) {
            const paragraphText = currentParagraph.join(' ');
            blocks.push(this.createTextBlock(paragraphText));
        }
    }

    /**
     * 刷新当前列表项到块数组
     */
    flushCurrentList(blocks, currentListItems, currentListType, currentListLevel) {
        if (currentListItems.length > 0 && currentListType) {
            for (const item of currentListItems) {
                if (currentListType === 'bullet') {
                    blocks.push(this.createBulletBlock(item, currentListLevel));
                } else if (currentListType === 'ordered') {
                    blocks.push(this.createOrderedBlock(item, currentListLevel));
                }
            }
        }
    }

    /**
     * 创建文本块
     */
    createTextBlock(content) {
         return {
             block_type: this.BlockType.TEXT,
             text: {
                 elements: this.parseTextElements(content)
             }
         };
     }

    /**
     * 创建标题块
     */
    createHeadingBlock(level, content) {
        const blockType = this.BlockType[`HEADING${level}`] || this.BlockType.HEADING1;
        const headingKey = `heading${level}`;
        
        const block = {
            block_type: blockType
        };
        
        block[headingKey] = {
            elements: this.parseTextElements(content)
        };
        
        return block;
    }

    /**
     * 创建无序列表块
     */
    createBulletBlock(content, level = 1) {
        return {
            block_type: this.BlockType.BULLET,
            bullet: {
                elements: this.parseTextElements(content)
            }
        };
    }

    /**
     * 创建有序列表块
     */
    createOrderedBlock(content, level = 1) {
        return {
            block_type: this.BlockType.ORDERED,
            ordered: {
                elements: this.parseTextElements(content)
            }
        };
    }

    /**
     * 创建代码块
     */
    createCodeBlock(content, language = 'text') {
        // 确保content是字符串类型
        const codeContent = Array.isArray(content) ? content.join('\n') : (content || '');
        
        return {
            block_type: this.BlockType.CODE,
            code: {
                language: language,
                elements: [{
                    text_run: {
                        content: codeContent
                    }
                }]
            }
        };
    }

    /**
     * 创建引用块
     */
    createQuoteBlock(content) {
        return {
            block_type: this.BlockType.QUOTE,
            quote: {
                elements: this.parseTextElements(content)
            }
        };
    }

    /**
     * 创建分割线块
     */
    createDividerBlock() {
        return {
            block_type: this.BlockType.DIVIDER,
            divider: {}
        };
    }

    /**
     * 解析文本元素，处理格式化
     */
    parseTextElements(text) {
        const elements = [];
        let currentPos = 0;
        
        // 匹配各种格式的正则表达式
        const patterns = [
            { type: 'link', regex: /\[([^\]]+)\]\(([^)]+)\)/g },
            { type: 'bold', regex: /\*\*([^*]+)\*\*/g },
            { type: 'italic', regex: /\*([^*]+)\*/g },
            { type: 'code', regex: /`([^`]+)`/g },
            { type: 'strikethrough', regex: /~~([^~]+)~~/g }
        ];

        // 找到所有匹配项并按位置排序
        const matches = [];
        for (const pattern of patterns) {
            let match;
            pattern.regex.lastIndex = 0; // 重置正则表达式
            while ((match = pattern.regex.exec(text)) !== null) {
                matches.push({
                    type: pattern.type,
                    start: match.index,
                    end: match.index + match[0].length,
                    content: match[1],
                    url: match[2] || null,
                    fullMatch: match[0]
                });
            }
        }

        // 按开始位置排序
        matches.sort((a, b) => a.start - b.start);

        // 处理重叠的匹配项（优先处理较长的匹配）
        const validMatches = [];
        for (const match of matches) {
            const hasOverlap = validMatches.some(vm => 
                (match.start < vm.end && match.end > vm.start)
            );
            if (!hasOverlap) {
                validMatches.push(match);
            }
        }

        // 重新按位置排序
        validMatches.sort((a, b) => a.start - b.start);

        // 构建元素数组
        for (const match of validMatches) {
            // 添加匹配前的普通文本
            if (match.start > currentPos) {
                const plainText = text.substring(currentPos, match.start);
                if (plainText) {
                    elements.push({
                        text_run: {
                            content: plainText,
                            text_element_style: {}
                        }
                    });
                }
            }

            // 添加格式化的元素
            if (match.type === 'link') {
                elements.push({
                    text_run: {
                        content: match.content,
                        text_element_style: {
                            link: {
                                url: match.url
                            }
                        }
                    }
                });
            } else if (match.type === 'bold') {
                elements.push({
                    text_run: {
                        content: match.content,
                        text_element_style: {
                            bold: true
                        }
                    }
                });
            } else if (match.type === 'italic') {
                elements.push({
                    text_run: {
                        content: match.content,
                        text_element_style: {
                            italic: true
                        }
                    }
                });
            } else if (match.type === 'code') {
                elements.push({
                    text_run: {
                        content: match.content,
                        text_element_style: {
                            code: true
                        }
                    }
                });
            } else if (match.type === 'strikethrough') {
                elements.push({
                    text_run: {
                        content: match.content,
                        text_element_style: {
                            strikethrough: true
                        }
                    }
                });
            }

            currentPos = match.end;
        }

        // 添加剩余的普通文本
        if (currentPos < text.length) {
            const remainingText = text.substring(currentPos);
            if (remainingText) {
                elements.push({
                    text_run: {
                        content: remainingText,
                        text_element_style: {}
                    }
                });
            }
        }

        // 如果没有任何格式化，返回简单的文本元素
        if (elements.length === 0) {
            elements.push({
                text_run: {
                    content: text,
                    text_element_style: {}
                }
            });
        }

        return elements;
    }

    /**
     * 获取块类型名称（用于调试）
     */
    getBlockTypeName(blockType) {
        const typeMap = {
            1: 'PAGE',
            2: 'TEXT',
            3: 'HEADING1',
            4: 'HEADING2', 
            5: 'HEADING3',
            6: 'HEADING4',
            7: 'HEADING5',
            8: 'HEADING6',
            9: 'HEADING7',
            10: 'HEADING8',
            11: 'HEADING9',
            12: 'BULLET',
            13: 'ORDERED',
            14: 'CODE',
            15: 'QUOTE',
            16: 'DIVIDER',
            17: 'IMAGE',
            18: 'TABLE',
            19: 'TABLE_CELL',
            20: 'VIEW',
            21: 'UNDEFINED',
            22: 'TODO',
            23: 'BITABLE',
            24: 'CALLOUT',
            25: 'CHAT_CARD',
            26: 'DIAGRAM',
            27: 'FILE',
            28: 'GRID',
            29: 'GRID_COLUMN',
            30: 'IFRAME',
            31: 'ISV',
            32: 'MINDNOTE'
        };
        return typeMap[blockType] || `UNKNOWN(${blockType})`;
    }

    /**
     * 获取块内容（用于调试）
     */
    getBlockContent(block) {
        if (block.text && block.text.elements) {
            return block.text.elements.map(el => el.text_run?.content || '').join('');
        }
        
        // 处理不同级别的标题
        for (let i = 1; i <= 6; i++) {
            const headingKey = `heading${i}`;
            if (block[headingKey] && block[headingKey].elements) {
                return block[headingKey].elements.map(el => el.text_run?.content || '').join('');
            }
        }
        
        if (block.code && block.code.elements) {
            return block.code.elements.map(el => el.text_run?.content || '').join('');
        }
        if (block.quote && block.quote.elements) {
            return block.quote.elements.map(el => el.text_run?.content || '').join('');
        }
        
        // 处理列表项
        if (block.bullet && block.bullet.elements) {
            return block.bullet.elements.map(el => el.text_run?.content || '').join('');
        }
        if (block.ordered && block.ordered.elements) {
            return block.ordered.elements.map(el => el.text_run?.content || '').join('');
        }
        
        return '[无内容]';
    }

    /**
     * 根据原始Markdown重新排序块
     */
    reorderBlocksByOriginalMarkdown(blocks, markdown) {
        console.log('📝 开始根据原始Markdown重新排序块');
        
        // 解析原始Markdown的结构，保持层级关系
        const lines = markdown.split('\n');
        const expectedOrder = [];
        let inCodeBlock = false;
        let codeBlockContent = [];
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmedLine = line.trim();
            
            if (!trimmedLine && !inCodeBlock) continue;
            
            // 处理代码块
            if (trimmedLine.startsWith('```')) {
                if (inCodeBlock) {
                    // 结束代码块
                    expectedOrder.push({
                        type: 'code',
                        content: codeBlockContent.join('\n'),
                        originalLine: codeBlockContent.join('\n'),
                        fullMatch: true // 需要完全匹配
                    });
                    codeBlockContent = [];
                    inCodeBlock = false;
                } else {
                    // 开始代码块
                    inCodeBlock = true;
                    codeBlockContent = [];
                }
                continue;
            }
            
            if (inCodeBlock) {
                codeBlockContent.push(line);
                continue;
            }
            
            // 识别不同类型的内容
            if (trimmedLine.match(/^#{1,6}\s+/)) {
                // 标题
                const level = trimmedLine.match(/^(#{1,6})/)[1].length;
                const content = trimmedLine.replace(/^#{1,6}\s+/, '').replace(/#+$/, '').trim();
                expectedOrder.push({
                    type: 'heading',
                    level: level,
                    content: content,
                    originalLine: trimmedLine,
                    fullMatch: true
                });
            } else if (trimmedLine.match(/^\s*\d+\.\s+/)) {
                // 有序列表（保持缩进信息）
                const indentMatch = line.match(/^(\s*)/);
                const indent = indentMatch ? indentMatch[1].length : 0;
                const content = trimmedLine.replace(/^\d+\.\s+/, '');
                expectedOrder.push({
                    type: 'ordered',
                    content: content,
                    originalLine: trimmedLine,
                    indent: indent,
                    fullMatch: true
                });
            } else if (trimmedLine.match(/^\s*[-*+]\s+/)) {
                // 无序列表（保持缩进信息）
                const indentMatch = line.match(/^(\s*)/);
                const indent = indentMatch ? indentMatch[1].length : 0;
                const content = trimmedLine.replace(/^[-*+]\s+/, '');
                expectedOrder.push({
                    type: 'bullet',
                    content: content,
                    originalLine: trimmedLine,
                    indent: indent,
                    fullMatch: true
                });
            } else if (trimmedLine === '---') {
                // 分割线
                expectedOrder.push({
                    type: 'divider',
                    content: '',
                    originalLine: trimmedLine,
                    fullMatch: true
                });
            } else if (trimmedLine.startsWith('**') && trimmedLine.endsWith('**')) {
                // 粗体文本（可能是独立段落）
                expectedOrder.push({
                    type: 'text',
                    content: trimmedLine,
                    originalLine: trimmedLine,
                    fullMatch: true
                });
            } else {
                // 普通文本
                expectedOrder.push({
                    type: 'text',
                    content: trimmedLine,
                    originalLine: trimmedLine,
                    fullMatch: false // 允许部分匹配
                });
            }
        }
        
        console.log(`📊 解析出${expectedOrder.length}个预期内容项`);
        console.log(`🔍 官方API返回${blocks.length}个块`);
        
        // 改进的匹配和重新排序算法
        const reorderedBlocks = [];
        const usedBlocks = new Set();
        let matchedCount = 0;
        
        for (let expectedIndex = 0; expectedIndex < expectedOrder.length; expectedIndex++) {
            const expected = expectedOrder[expectedIndex];
            let bestMatch = null;
            let bestMatchIndex = -1;
            let bestScore = 0;
            
            // 查找最佳匹配的块
            for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
                if (usedBlocks.has(blockIndex)) continue;
                
                const block = blocks[blockIndex];
                const score = this.calculateMatchScore(block, expected, expectedIndex, expectedOrder);
                
                if (score > bestScore) {
                    bestScore = score;
                    bestMatch = block;
                    bestMatchIndex = blockIndex;
                }
            }
            
            if (bestMatch && bestScore > 0.3) { // 设置匹配阈值
                reorderedBlocks.push(bestMatch);
                usedBlocks.add(bestMatchIndex);
                matchedCount++;
            } else {
                console.log(`⚠️ 未找到匹配项: ${expected.type} - ${expected.content.substring(0, 50)}...`);
            }
        }
        
        // 添加未匹配的块到末尾
        for (let i = 0; i < blocks.length; i++) {
            if (!usedBlocks.has(i)) {
                reorderedBlocks.push(blocks[i]);
                console.log(`➕ 添加未匹配块: ${this.getBlockTypeName(blocks[i].block_type)} - ${this.getBlockContent(blocks[i]).substring(0, 50)}...`);
            }
        }
        
        console.log(`✅ 重新排序完成，共${reorderedBlocks.length}个块，成功匹配${matchedCount}个`);
        return reorderedBlocks;
    }

    /**
     * 计算块与预期内容的匹配分数
     */
    calculateMatchScore(block, expected, expectedIndex, expectedOrder) {
        const blockContent = this.getBlockContent(block).toLowerCase().trim();
        const expectedContent = expected.content.toLowerCase().trim();
        
        let score = 0;
        
        // 基础类型匹配
        const typeMatch = this.isBlockTypeMatching(block, expected);
        if (!typeMatch) return 0;
        
        score += 0.5; // 类型匹配基础分
        
        // 内容匹配
        if (expectedContent) {
            if (expected.fullMatch) {
                // 需要完全匹配
                if (blockContent === expectedContent) {
                    score += 0.4;
                } else if (blockContent.includes(expectedContent) || expectedContent.includes(blockContent)) {
                    score += 0.3;
                } else {
                    // 计算相似度
                    const similarity = this.calculateStringSimilarity(blockContent, expectedContent);
                    score += similarity * 0.3;
                }
            } else {
                // 允许部分匹配
                if (blockContent.includes(expectedContent) || expectedContent.includes(blockContent)) {
                    score += 0.3;
                } else {
                    const similarity = this.calculateStringSimilarity(blockContent, expectedContent);
                    score += similarity * 0.2;
                }
            }
        } else {
            // 无内容要求（如分割线）
            score += 0.3;
        }
        
        // 位置权重：越接近预期位置分数越高
        const positionWeight = Math.max(0, 1 - Math.abs(expectedIndex - block.originalIndex) / expectedOrder.length);
        score += positionWeight * 0.1;
        
        return score;
    }

    /**
     * 检查块类型是否匹配
     */
    isBlockTypeMatching(block, expected) {
        switch (expected.type) {
            case 'heading':
                return block.block_type >= 3 && block.block_type <= 10;  // HEADING1(3) 到 HEADING5(7)
            case 'ordered':
                return block.block_type === 13;  // ORDERED 现在是 13
            case 'bullet':
                return block.block_type === 12;  // BULLET 现在是 12
            case 'text':
            case 'paragraph':  // paragraph类型也应该匹配TEXT块
                return block.block_type === 2;   // TEXT 现在是 2
            case 'code':
                return block.block_type === 14;  // CODE 现在是 14
            case 'divider':
                return block.block_type === 16;  // DIVIDER 现在是 16
            default:
                return false;
        }
    }

    /**
     * 计算字符串相似度
     */
    calculateStringSimilarity(str1, str2) {
        if (str1 === str2) return 1;
        if (!str1 || !str2) return 0;
        
        const longer = str1.length > str2.length ? str1 : str2;
        const shorter = str1.length > str2.length ? str2 : str1;
        
        if (longer.length === 0) return 1;
        
        const editDistance = this.levenshteinDistance(longer, shorter);
        return (longer.length - editDistance) / longer.length;
    }

    /**
     * 计算编辑距离
     */
    levenshteinDistance(str1, str2) {
        const matrix = [];
        
        for (let i = 0; i <= str2.length; i++) {
            matrix[i] = [i];
        }
        
        for (let j = 0; j <= str1.length; j++) {
            matrix[0][j] = j;
        }
        
        for (let i = 1; i <= str2.length; i++) {
            for (let j = 1; j <= str1.length; j++) {
                if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
                    matrix[i][j] = matrix[i - 1][j - 1];
                } else {
                    matrix[i][j] = Math.min(
                        matrix[i - 1][j - 1] + 1,
                        matrix[i][j - 1] + 1,
                        matrix[i - 1][j] + 1
                    );
                }
            }
        }
        
        return matrix[str2.length][str1.length];
    }

    /**
     * 检查块是否与预期内容匹配（保留原方法作为备用）
     */
    isBlockMatching(block, expected) {
        return this.isBlockTypeMatching(block, expected);
    }

}

module.exports = FeishuMarkdownConverter;