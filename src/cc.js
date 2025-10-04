const { spawn } = require('child_process');
const path = require('path');
const config = require('./config');

// 创建一个简单的日志函数，避免循环依赖
const addLog = (level, message, data) => {
  console.log(`[${new Date().toISOString()}] ${level}: ${message}`);
  if (data) console.log(JSON.stringify(data, null, 2));
};

/**
 * 运行Claude Code命令行工具
 * @param {string} projectDir - 项目目录路径
 * @param {string} topic - 研究主题
 * @returns {Promise<void>}
 */
async function runClaudeCode(projectDir, topic) {
  return new Promise((resolve, reject) => {
    // 获取Claude配置
    const claudeConfig = config.getClaudeConfig();
    const timeout = claudeConfig.timeout || 3600000; // 默认1小时
    const verbose = claudeConfig.verbose || false;
    
    // 构建claude命令（不是claude code）
    const command = 'claude';
    const args = ['-p', topic];  // 移除不支持的--no-interactive参数
    
    // 如果启用verbose模式，添加--verbose参数
    if (verbose) {
      args.push('--verbose');
    }
    
    addLog('DEBUG', 'Claude Code执行开始', {
      command,
      args,
      cwd: projectDir,
      topic,
      timeout: `${timeout / 1000}秒`,
      verbose
    });
    
    let stdout = '';
    let stderr = '';
    
    // 在项目目录中执行命令
    const claudeProcess = spawn(command, args, {
      cwd: projectDir,
      stdio: ['ignore', 'pipe', 'pipe']  // 忽略stdin输入，避免等待用户交互
    });
    
    // 捕获stdout
    claudeProcess.stdout.on('data', (data) => {
      const output = data.toString();
      stdout += output;
      addLog('DEBUG', 'Claude stdout', { output: output.trim() });
      // 同时输出到控制台
      process.stdout.write(output);
    });
    
    // 捕获stderr
    claudeProcess.stderr.on('data', (data) => {
      const output = data.toString();
      stderr += output;
      addLog('DEBUG', 'Claude stderr', { output: output.trim() });
      // 同时输出到控制台
      process.stderr.write(output);
    });
    
    // 处理进程结束
    claudeProcess.on('close', (code) => {
      addLog('DEBUG', 'Claude进程结束', {
        exitCode: code,
        stdoutLength: stdout.length,
        stderrLength: stderr.length
      });
      
      if (code === 0) {
        addLog('SUCCESS', 'Claude执行成功', {
          exitCode: code,
          outputSummary: {
            stdoutLines: stdout.split('\n').length,
            stderrLines: stderr.split('\n').length
          }
        });
        resolve();
      } else {
        const error = new Error(`Claude执行失败，退出码: ${code}`);
        addLog('ERROR', 'Claude执行失败', {
          exitCode: code,
          stdout: stdout.slice(-1000), // 最后1000字符
          stderr: stderr.slice(-1000)  // 最后1000字符
        });
        reject(error);
      }
    });
    
    // 处理进程错误
    claudeProcess.on('error', (error) => {
      addLog('ERROR', 'Claude进程启动失败', {
        error: error.message,
        code: error.code,
        errno: error.errno,
        syscall: error.syscall,
        path: error.path
      });
      
      if (error.code === 'ENOENT') {
        reject(new Error('未找到claude命令，请确保Claude已正确安装'));
      } else {
        reject(new Error(`启动Claude失败: ${error.message}`));
      }
    });
    
    // 使用配置的超时时间，因为Claude分析可能需要较长时间
    const timeoutHandle = setTimeout(() => {
      addLog('WARN', 'Claude执行超时，正在终止进程');
      claudeProcess.kill('SIGTERM');
      reject(new Error('Claude执行超时'));
    }, timeout);
    
    claudeProcess.on('close', () => {
      clearTimeout(timeoutHandle);
    });
  });
}

/**
 * 检查Claude Code是否可用
 * @returns {Promise<boolean>}
 */
async function checkClaudeCodeAvailable() {
  return new Promise((resolve) => {
    const checkProcess = spawn('claude', ['--version'], {
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    checkProcess.on('close', (code) => {
      resolve(code === 0);
    });
    
    checkProcess.on('error', () => {
      resolve(false);
    });
  });
}

module.exports = {
  runClaudeCode,
  checkClaudeCodeAvailable
};