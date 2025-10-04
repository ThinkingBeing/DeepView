const fs = require('fs-extra');
const path = require('path');
const chalk = require('chalk');
const ora = require('ora');
const { runClaudeCode } = require('./cc');
const { pushContent } = require('./push');
const { ConfigLoader } = require('./config-loader');
const JSON5 = require('json5');

// 全局日志收集器
let executionLogs = [];

function addLog(level, message, data = null) {
  const timestamp = new Date().toISOString();
  const logEntry = {
    timestamp,
    level,
    message,
    data
  };
  executionLogs.push(logEntry);
  
  // 同时输出到控制台
  const colorMap = {
    'INFO': chalk.blue,
    'SUCCESS': chalk.green,
    'ERROR': chalk.red,
    'WARN': chalk.yellow,
    'DEBUG': chalk.gray
  };
  const colorFn = colorMap[level] || chalk.white;
  console.log(`[${timestamp}] ${colorFn(level)}: ${message}`);
  if (data) {
    console.log(chalk.gray(JSON.stringify(data, null, 2)));
  }
}

async function saveExecutionLogs(projectDir) {
  const logFile = path.join(projectDir, 'agent-output.md');
  let content = '# Claude Code 执行详细日志\n\n';
  content += `执行时间: ${new Date().toLocaleString()}\n`;
  content += `项目目录: ${projectDir}\n\n`;
  
  content += '## 执行步骤\n\n';
  
  executionLogs.forEach((log, index) => {
    content += `### ${index + 1}. [${log.level}] ${log.message}\n`;
    content += `时间: ${log.timestamp}\n\n`;
    if (log.data) {
      content += '```json\n';
      content += JSON.stringify(log.data, null, 2);
      content += '\n```\n\n';
    }
  });
  
  await fs.writeFile(logFile, content, 'utf8');
  addLog('INFO', `执行日志已保存到: ${logFile}`);
}

/**
 * 运行研究任务的主函数
 * @param {string|object} topicOrConfig - 研究主题字符串或主题配置对象
 * @param {object} options - 选项配置
 */
async function runResearch(topicOrConfig, options) {
  const spinner = ora('正在初始化项目...').start();
  let projectDir;
  
  // 处理参数，支持字符串主题或配置对象
  let name, prompt;
  if (typeof topicOrConfig === 'string') {
    // 向后兼容：直接传入主题字符串
    name = topicOrConfig;
    prompt = topicOrConfig;
  } else if (typeof topicOrConfig === 'object' && topicOrConfig.name) {
    // 新方式：传入主题配置对象
    name = topicOrConfig.name;
    prompt = topicOrConfig.prompt || topicOrConfig.name;
  } else {
    throw new Error('无效的主题参数');
  }
  
  try {
    addLog('INFO', '开始执行研究任务', { name, prompt, options });
    
    // 1. 创建项目目录
    addLog('INFO', '步骤1: 创建项目目录');
    projectDir = await createProjectDirectory(name);
    spinner.succeed(`项目目录创建成功: ${projectDir}`);
    addLog('SUCCESS', '项目目录创建成功', { projectDir });
    
    // 2. 复制模板文件
    spinner.start('正在复制模板文件...');
    addLog('INFO', '步骤2: 复制模板文件');
    await copyTemplateFiles(projectDir);
    spinner.succeed('模板文件复制完成');
    addLog('SUCCESS', '模板文件复制完成');
    
    // 2.1 抽取并写入主题关联信息源到项目目录
    const configLoader = new ConfigLoader();
    const topicObj = typeof topicOrConfig === 'object' ? topicOrConfig : null;
    if (topicObj && Array.isArray(topicObj.sources) && topicObj.sources.length > 0) {
      addLog('INFO', '步骤2.1: 抽取主题信息源');
      const sources = await configLoader.getSourcesByNames(topicObj.sources);
      if (!sources || sources.length === 0) {
        addLog('WARN', '未在信息源配置中找到匹配的源', { requested: topicObj.sources });
      } else {
        const sourcesJson5Path = path.join(projectDir, 'Sources.json5');
        const payload = { Sources: sources };
        const content = JSON5.stringify(payload, null, 2);
        await fs.writeFile(sourcesJson5Path, content, 'utf8');
        addLog('SUCCESS', '已写入主题信息源到项目目录', { sourcesJson5Path, count: sources.length });
      }
    } else {
      addLog('WARN', '主题未配置sources，保留模板默认信息源');
    }

    // 3. 运行Claude Code
    spinner.start('正在运行Claude Code分析...');
    addLog('INFO', '步骤3: 运行Claude Code分析', { command: `claude -p "${prompt}"`, cwd: projectDir });
    
    try {
      await runClaudeCode(projectDir, prompt);
      spinner.succeed('Claude Code分析完成');
      addLog('SUCCESS', 'Claude Code分析完成');
    } catch (claudeError) {
      addLog('ERROR', 'Claude Code执行失败', { 
        error: claudeError.message,
        stack: claudeError.stack 
      });
      throw claudeError;
    }
    
    // 4. 检查results目录状态
    addLog('INFO', '步骤4: 检查results目录状态');
    const resultsDir = path.join(projectDir, 'results');
    const resultsExists = await fs.pathExists(resultsDir);
    addLog('INFO', `results目录存在: ${resultsExists}`, { resultsDir });
    
    if (resultsExists) {
      const files = await fs.readdir(resultsDir);
      addLog('INFO', `results目录文件列表`, { files });
      const markdownFiles = files.filter(file => file.endsWith('.md'));
      addLog('INFO', `markdown文件数量: ${markdownFiles.length}`, { markdownFiles });
    }
    
    // 5. 获取最新结果文件
    spinner.start('正在获取分析结果...');
    addLog('INFO', '步骤5: 获取最新结果文件');
    
    try {
      const resultFile = await getLatestResultFile(projectDir);
      spinner.succeed(`获取到结果文件: ${path.basename(resultFile)}`);
      addLog('SUCCESS', '获取到结果文件', { resultFile });
      
      // 6. 推送内容
      spinner.start('正在推送内容...');
      addLog('INFO', '步骤6: 推送内容', { pushType: options.push });
      await pushContent(resultFile, options.push);
      spinner.succeed('内容推送完成');
      addLog('SUCCESS', '内容推送完成');
      
    } catch (resultError) {
      if (resultError.message.includes('未找到markdown结果文件') || resultError.message.includes('results目录不存在')) {
        spinner.warn('未找到结果文件，Claude分析可能仍在进行中或未生成输出文件');
        addLog('WARN', '未找到结果文件', { 
          message: '这可能是因为Claude分析仍在进行中，或者分析过程中没有生成输出文件',
          suggestion: '请检查项目目录中的results文件夹，或稍后重新运行',
          resultsDir: path.join(projectDir, 'results')
        });
        // 不抛出错误，让程序正常结束
      } else {
        addLog('ERROR', '获取结果文件失败', { 
          error: resultError.message,
          resultsDir: path.join(projectDir, 'results')
        });
        throw resultError;
      }
    }
    
  } catch (error) {
    // 如果是结果文件相关的错误，已经在上面处理了，不需要再次报错
    if (!error.message.includes('未找到markdown结果文件') && !error.message.includes('results目录不存在')) {
      spinner.fail('执行失败');
      addLog('ERROR', '任务执行失败', { 
        error: error.message,
        stack: error.stack 
      });
      throw error;
    }
  } finally {
    // 保存执行日志
    if (projectDir) {
      await saveExecutionLogs(projectDir);
    }
  }
}

/**
 * 创建项目目录
 * @param {string} name - 主题名称
 * @returns {string} 项目目录路径
 */
async function createProjectDirectory(name) {
  // 使用name作为目录名（清理非法字符）
  const safeName = name.replace(/[\n\r]+/g, ' ').substring(0, 80).replace(/[/\\?%*:|"<>]/g, '_').trim();
  const dirName = safeName || 'topic';
  
  const projectsDir = path.join(process.cwd(), 'projects');
  const projectDir = path.join(projectsDir, dirName);
  
  addLog('DEBUG', '创建项目目录', { 
    name,
    dirName, 
    projectDir
  });
  
  await fs.ensureDir(projectDir);
  return projectDir;
}

/**
 * 复制模板文件到项目目录
 * @param {string} projectDir - 项目目录路径
 */
async function copyTemplateFiles(projectDir) {
  const templateDir = path.join(process.cwd(), 'template');
  
  addLog('DEBUG', '开始复制模板文件', { templateDir, projectDir });
  
  // 检查模板目录是否存在
  if (!(await fs.pathExists(templateDir))) {
    const error = new Error('模板目录不存在');
    addLog('ERROR', '模板目录不存在', { templateDir });
    throw error;
  }
  
  // 复制所有文件和子目录
  await fs.copy(templateDir, projectDir);
  addLog('DEBUG', '模板文件复制完成');
  
  // 列出复制后的文件
  const files = await fs.readdir(projectDir);
  addLog('DEBUG', '项目目录文件列表', { files });
}

/**
 * 获取results目录中最新的markdown文件
 * @param {string} projectDir - 项目目录路径
 * @returns {string} 最新结果文件路径
 */
async function getLatestResultFile(projectDir) {
  const resultsDir = path.join(projectDir, 'results');
  
  addLog('DEBUG', '开始获取最新结果文件', { resultsDir });
  
  if (!(await fs.pathExists(resultsDir))) {
    const error = new Error('results目录不存在');
    addLog('ERROR', 'results目录不存在', { resultsDir });
    throw error;
  }
  
  const files = await fs.readdir(resultsDir);
  addLog('DEBUG', 'results目录文件列表', { files });
  
  const markdownFiles = files.filter(file => file.endsWith('.md'));
  addLog('DEBUG', 'markdown文件列表', { markdownFiles });
  
  if (markdownFiles.length === 0) {
    const error = new Error('未找到markdown结果文件');
    addLog('ERROR', '未找到markdown结果文件', { 
      resultsDir, 
      allFiles: files,
      markdownFiles 
    });
    throw error;
  }
  
  // 获取文件的创建时间并排序
  const filesWithStats = await Promise.all(
    markdownFiles.map(async (file) => {
      const filePath = path.join(resultsDir, file);
      const stats = await fs.stat(filePath);
      return {
        path: filePath,
        name: file,
        mtime: stats.mtime,
        size: stats.size
      };
    })
  );
  
  addLog('DEBUG', '文件统计信息', { filesWithStats });
  
  // 按修改时间降序排序，获取最新的文件
  filesWithStats.sort((a, b) => b.mtime - a.mtime);
  
  const latestFile = filesWithStats[0];
  addLog('DEBUG', '选择的最新文件', { latestFile });
  
  return latestFile.path;
}

module.exports = {
  runResearch,
  addLog,
  saveExecutionLogs
};