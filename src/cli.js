#!/usr/bin/env node

const { Command } = require('commander');
const chalk = require('chalk');
const { runResearch } = require('./run');
const { ConfigLoader } = require('./config-loader');
const { start: startWeb } = require('./web/server');

const program = new Command();
const configLoader = new ConfigLoader();

program
  .name('deep-view')
  .description('一个Node.js命令行工具，用于研究主题分析和内容推送')
  .version('1.0.0');

// 单个主题研究命令（保持向后兼容）
program
  .command('run')
  .argument('<topic>', '研究主题')
  .option('-p, --push <type>', '推送类型 (feishu, wechat)', 'feishu')
  .description('运行单个研究主题')
  .action(async (topic, options) => {
    try {
      console.log(chalk.blue('🚀 开始研究主题:'), chalk.green(topic));
      
      await runResearch(topic, options);
      
      console.log(chalk.green('✅ 研究完成！'));
    } catch (error) {
      console.error(chalk.red('❌ 执行失败:'), error.message);
      process.exit(1);
    }
  });

// 批量研究命令（从配置文件）
program
  .command('batch')
  .option('-c, --config <file>', '配置文件名', 'topics.json5')
  .option('-t, --topic <name>', '指定运行特定主题（可选）')
  .option('-p, --push <type>', '覆盖推送类型 (feishu, wechat)')
  .description('从配置文件批量运行研究主题')
  .action(async (options) => {
    try {
      console.log(chalk.blue('📋 开始批量研究任务...'));
      
      // 加载配置文件
      const config = await configLoader.loadConfig(options.config);
      
      if (!config.topics || config.topics.length === 0) {
        console.log(chalk.yellow('⚠️  配置文件中没有找到研究主题'));
        return;
      }

      let topicsToRun = configLoader.getEnabledTopics(config);
      
      // 如果指定了特定主题，只运行该主题
      if (options.topic) {
        const specificTopic = configLoader.findTopicByName(config, options.topic);
        if (specificTopic) {
          topicsToRun = [specificTopic];
          console.log(chalk.blue(`🎯 运行指定主题: ${options.topic}`));
        } else {
          console.error(chalk.red(`❌ 未找到主题: ${options.topic}`));
          process.exit(1);
        }
      }

      console.log(chalk.blue(`📊 共找到 ${topicsToRun.length} 个启用的研究主题`));

      // 逐个运行主题
      for (let i = 0; i < topicsToRun.length; i++) {
        const topic = topicsToRun[i];
        const topicOptions = {
          push: options.push || topic.push || config.defaultPush || 'feishu'
        };

        console.log(chalk.blue(`\n[${i + 1}/${topicsToRun.length}] 🚀 开始研究主题:`), chalk.green(topic.name));
        
        if (topic.prompt) {
          console.log(chalk.gray(`📝 提示词: ${topic.prompt.split('\n')[0]}...`));
        }

        try {
          await runResearch(topic, topicOptions);
          console.log(chalk.green(`✅ 主题 "${topic.name}" 研究完成！`));
        } catch (error) {
          console.error(chalk.red(`❌ 主题 "${topic.name}" 执行失败:`), error.message);
          // 继续执行下一个主题，不中断整个批量任务
        }
      }
      
      console.log(chalk.green('\n🎉 批量研究任务完成！'));
    } catch (error) {
      console.error(chalk.red('❌ 批量执行失败:'), error.message);
      process.exit(1);
    }
  });

// 配置管理命令
program
  .command('config')
  .description('配置文件管理')
  .action(async () => {
    console.log(chalk.blue('📁 配置文件管理'));
    
    const configFiles = await configLoader.listConfigFiles();
    
    if (configFiles.length === 0) {
      console.log(chalk.yellow('⚠️  未找到配置文件'));
      console.log(chalk.blue('💡 使用以下命令创建示例配置文件:'));
      console.log(chalk.gray('  deep-view init-config'));
    } else {
      console.log(chalk.green('📋 可用的配置文件:'));
      configFiles.forEach(file => {
        console.log(chalk.gray(`  - ${file}`));
      });
    }
  });

// 初始化配置文件命令
program
  .command('init-config')
  .option('-f, --file <name>', '配置文件名', 'topics.json5')
  .description('创建示例配置文件')
  .action(async (options) => {
    await configLoader.createExampleConfig(options.file);
  });

// 保持向后兼容：默认命令
program
  .argument('[topic]', '研究主题（可选，用于向后兼容）')
  .option('-p, --push <type>', '推送类型 (feishu, wechat)', 'feishu')
  .action(async (topic, options) => {
    if (topic) {
      // 向后兼容：直接运行单个主题
      try {
        console.log(chalk.blue('🚀 开始研究主题:'), chalk.green(topic));
        
        await runResearch(topic, options);
        
        console.log(chalk.green('✅ 研究完成！'));
      } catch (error) {
        console.error(chalk.red('❌ 执行失败:'), error.message);
        process.exit(1);
      }
    } else {
      // 显示帮助信息
      program.help();
    }
  });

// Web管理界面命令
program
  .command('web')
  .option('-p, --port <number>', '端口', '3000')
  .description('启动Web管理界面')
  .action((options) => {
    const port = parseInt(options.port, 10) || 3000;
    startWeb(port);
  });
program.parse();