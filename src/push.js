const fs = require('fs-extra');
const chalk = require('chalk');
const FeishuPusher = require('./pushers/feishu');
const FeishuImporter = require('./pushers/feishu_import');
const WechatPusher = require('./pushers/wechat');
const config = require('./config');

/**
 * 推送内容的主函数
 * @param {string} filePath - 结果文件路径
 * @param {string} pushType - 推送类型
 */
async function pushContent(filePath, pushType) {
  const content = await fs.readFile(filePath, 'utf8');
  
  const pusher = createPusher(pushType);
  await pusher.push(content, filePath);
}

/**
 * 创建推送器工厂函数
 * @param {string} type - 推送类型
 * @returns {Object} 推送器实例
 */
function createPusher(type) {
  switch (type.toLowerCase()) {
    case 'feishu':
      // 使用新的飞书导入功能作为临时替代方案
      console.log(chalk.yellow('🔄 使用新的飞书导入功能替代传统推送'));
      return new FeishuImportPusher();
    case 'feishu-legacy':
      // 保留原有的飞书推送功能
      return new FeishuPusher();
    case 'wechat':
      return new WechatPusher();
    default:
      return new ConsolePusher();
  }
}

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
 * 控制台推送器（默认，用于测试）
 */
class ConsolePusher extends BasePusher {
  async push(content, filePath) {
    const title = this.extractTitle(content);
    
    console.log(chalk.blue('📤 控制台输出:'));
    console.log(chalk.gray(`标题: ${title}`));
    console.log(chalk.gray(`文件: ${filePath}`));
    console.log(chalk.gray('内容预览:'));
    console.log(chalk.white('─'.repeat(50)));
    
    // 显示内容的前500个字符
    const preview = content.length > 500 ? content.substring(0, 500) + '...' : content;
    console.log(preview);
    
    console.log(chalk.white('─'.repeat(50)));
    console.log(chalk.green('✅ 控制台输出完成'));
  }
}

/**
 * 飞书导入推送器适配器
 * 将飞书导入器适配为推送器接口
 */
class FeishuImportPusher extends BasePusher {
  constructor() {
    super();
    this.name = 'FeishuImport';
    
    // 获取飞书配置
    const feishuConfig = config.getFeishuConfig();
    this.importer = new FeishuImporter(feishuConfig);
  }

  async push(content, filePath) {
    const title = this.extractTitle(content);
    
    console.log(chalk.blue('📤 推送到飞书（导入模式）:'));
    console.log(chalk.gray(`标题: ${title}`));
    console.log(chalk.gray(`文件: ${filePath}`));
    
    try {
      // 验证配置
      if (!config.validateFeishuConfig()) {
        console.log(chalk.yellow('⚠️  飞书配置不完整，请设置 FEISHU_APP_ID 和 FEISHU_APP_SECRET 环境变量'));
        await this.simulatePush();
        return;
      }

      // 创建临时文件用于导入
      const tempFilePath = `/tmp/temp_${Date.now()}.md`;
      await fs.writeFile(tempFilePath, content, 'utf8');
      
      try {
        // 获取飞书配置中的知识库参数
        const feishuConfig = config.getFeishuConfig();
        
        // 使用导入器进行导入，包含知识库参数
        const result = await this.importer.importMarkdownDocument(tempFilePath, {
          title: title,
          wikiSpaceId: feishuConfig.wiki_space_id,
          parentNodeToken: feishuConfig.parent_node_token
        });
        
        // 检查导入结果
        if (result.success) {
          console.log(chalk.green('✅ 飞书导入完成'));
          console.log(chalk.gray(`文档链接: ${result.documentUrl || '暂无链接'}`));
          
          return {
            success: true,
            url: result.documentUrl,
            document_id: result.document?.document_id,
            title: title
          };
        } else {
          throw new Error(result.error || '导入失败');
        }
        
      } finally {
        // 清理临时文件
        try {
          await fs.unlink(tempFilePath);
        } catch (error) {
          // 忽略清理错误
        }
      }
      
    } catch (error) {
      console.log(chalk.red('❌ 飞书导入失败:'), error.message);
      console.log(chalk.yellow('使用模拟推送...'));
      await this.simulatePush();
      return { success: false, error: error.message };
    }
  }

  async simulatePush() {
    console.log(chalk.yellow('🎭 模拟飞书导入推送...'));
    await new Promise(resolve => setTimeout(resolve, 1000));
    console.log(chalk.green('✅ 模拟推送完成'));
  }
}

module.exports = {
  pushContent,
  createPusher,
  BasePusher,
  ConsolePusher,
  FeishuImportPusher
};