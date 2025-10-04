const express = require('express');
const path = require('path');
const fs = require('fs-extra');
const JSON5 = require('json5');
const { ConfigLoader } = require('../config-loader');
const { runResearch } = require('../run');

/**
 * 自定义JSON5解析器，支持模板字符串语法和反斜杠行继续符
 * @param {string} content - JSON5内容
 * @returns {Object} 解析后的对象
 */
function parseJSON5WithTemplateStrings(content) {
  // 预处理：处理反斜杠行继续符
  let processedContent = content;
  
  // 处理字符串中的反斜杠行继续符（在引号内的情况）
  processedContent = processedContent.replace(/"([^"]*?)\\(\s*\n\s*)([^"]*?)"/g, (match, before, whitespace, after) => {
    // 将反斜杠行继续符替换为实际的换行符
    return `"${before}\n${after}"`;
  });
  
  // 预处理：将模板字符串转换为普通字符串
  processedContent = processedContent.replace(/`([^`]*)`/g, (match, content) => {
    // 转义内容中的特殊字符，但保留真实的换行符
    const escaped = content
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t');
    return `"${escaped}"`;
  });
  
  // 使用标准JSON5解析器解析处理后的内容
  return JSON5.parse(processedContent);
}

const app = express();
const configLoader = new ConfigLoader();

// 中间件
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// API路由

// 获取所有研究主题
app.get('/api/topics', async (req, res) => {
  try {
    const config = await configLoader.loadConfig();
    res.json({
      success: true,
      data: config.topics || []
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 创建新的研究主题
app.post('/api/topics', async (req, res) => {
  try {
    const { name, prompt, push, enabled, sources } = req.body;
    
    if (!name || !prompt || !sources || !Array.isArray(sources)) {
      return res.status(400).json({
        success: false,
        message: '缺少必要字段：name, prompt, sources'
      });
    }

    const config = await configLoader.loadConfig();
    
    // 检查名称是否重复
    if (config.topics.find(topic => topic.name === name)) {
      return res.status(400).json({
        success: false,
        message: '主题名称已存在'
      });
    }

    const newTopic = {
      name,
      prompt,
      push: push || config.defaultPush || 'feishu',
      enabled: enabled !== undefined ? enabled : true,
      sources
    };

    config.topics.push(newTopic);
    await configLoader.saveConfig(config);

    res.json({
      success: true,
      data: newTopic
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 更新研究主题
app.put('/api/topics/:name', async (req, res) => {
  try {
    const { name: oldName } = req.params;
    const { name, prompt, push, enabled, sources } = req.body;

    const config = await configLoader.loadConfig();
    const topicIndex = config.topics.findIndex(topic => topic.name === oldName);

    if (topicIndex === -1) {
      return res.status(404).json({
        success: false,
        message: '主题不存在'
      });
    }

    // 如果修改了名称，检查新名称是否重复
    if (name && name !== oldName && config.topics.find(topic => topic.name === name)) {
      return res.status(400).json({
        success: false,
        message: '主题名称已存在'
      });
    }

    const updatedTopic = {
      ...config.topics[topicIndex],
      ...(name && { name }),
      ...(prompt && { prompt }),
      ...(push && { push }),
      ...(enabled !== undefined && { enabled }),
      ...(sources && { sources })
    };

    config.topics[topicIndex] = updatedTopic;
    await configLoader.saveConfig(config);

    res.json({
      success: true,
      data: updatedTopic
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 删除研究主题
app.delete('/api/topics/:name', async (req, res) => {
  try {
    const { name } = req.params;
    const config = await configLoader.loadConfig();
    
    const topicIndex = config.topics.findIndex(topic => topic.name === name);
    if (topicIndex === -1) {
      return res.status(404).json({
        success: false,
        message: '主题不存在'
      });
    }

    config.topics.splice(topicIndex, 1);
    await configLoader.saveConfig(config);

    res.json({
      success: true,
      message: '主题删除成功'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 获取所有信息源
app.get('/api/sources', async (req, res) => {
  try {
    const sourcesPath = path.join(process.cwd(), 'config', 'sources.json5');
    
    if (!await fs.pathExists(sourcesPath)) {
      return res.json({
        success: true,
        data: []
      });
    }

    const sourcesContent = await fs.readFile(sourcesPath, 'utf8');
    const sourcesConfig = parseJSON5WithTemplateStrings(sourcesContent);
    
    res.json({
      success: true,
      data: sourcesConfig.Sources || []
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 创建新的信息源
app.post('/api/sources', async (req, res) => {
  try {
    const { Name, Type, Description, HowToGetInfo } = req.body;
    
    if (!Name || !Type || !Description || !HowToGetInfo) {
      return res.status(400).json({
        success: false,
        message: '缺少必要字段：Name, Type, Description, HowToGetInfo'
      });
    }

    const sourcesPath = path.join(process.cwd(), 'config', 'sources.json5');
    let sourcesConfig = { Sources: [] };

    if (await fs.pathExists(sourcesPath)) {
      const sourcesContent = await fs.readFile(sourcesPath, 'utf8');
      sourcesConfig = parseJSON5WithTemplateStrings(sourcesContent);
    }

    // 检查名称是否重复
    if (sourcesConfig.Sources.find(source => source.Name === Name)) {
      return res.status(400).json({
        success: false,
        message: '信息源名称已存在'
      });
    }

    const newSource = { Name, Type, Description, HowToGetInfo };
    sourcesConfig.Sources.push(newSource);

    await fs.writeFile(sourcesPath, JSON5.stringify(sourcesConfig, null, 2));

    res.json({
      success: true,
      data: newSource
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 更新信息源
app.put('/api/sources/:name', async (req, res) => {
  try {
    const { name: oldName } = req.params;
    const { Name, Type, Description, HowToGetInfo } = req.body;

    const sourcesPath = path.join(process.cwd(), 'config', 'sources.json5');
    
    if (!await fs.pathExists(sourcesPath)) {
      return res.status(404).json({
        success: false,
        message: '信息源配置文件不存在'
      });
    }

    const sourcesContent = await fs.readFile(sourcesPath, 'utf8');
    const sourcesConfig = parseJSON5WithTemplateStrings(sourcesContent);

    const sourceIndex = sourcesConfig.Sources.findIndex(source => source.Name === oldName);
    if (sourceIndex === -1) {
      return res.status(404).json({
        success: false,
        message: '信息源不存在'
      });
    }

    // 如果修改了名称，检查新名称是否重复
    if (Name && Name !== oldName && sourcesConfig.Sources.find(source => source.Name === Name)) {
      return res.status(400).json({
        success: false,
        message: '信息源名称已存在'
      });
    }

    const updatedSource = {
      ...sourcesConfig.Sources[sourceIndex],
      ...(Name && { Name }),
      ...(Type && { Type }),
      ...(Description && { Description }),
      ...(HowToGetInfo && { HowToGetInfo })
    };

    sourcesConfig.Sources[sourceIndex] = updatedSource;
    await fs.writeFile(sourcesPath, JSON5.stringify(sourcesConfig, null, 2));

    res.json({
      success: true,
      data: updatedSource
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 删除信息源
app.delete('/api/sources/:name', async (req, res) => {
  try {
    const { name } = req.params;
    const sourcesPath = path.join(process.cwd(), 'config', 'sources.json5');
    
    if (!await fs.pathExists(sourcesPath)) {
      return res.status(404).json({
        success: false,
        message: '信息源配置文件不存在'
      });
    }

    const sourcesContent = await fs.readFile(sourcesPath, 'utf8');
    const sourcesConfig = parseJSON5WithTemplateStrings(sourcesContent);

    const sourceIndex = sourcesConfig.Sources.findIndex(source => source.Name === name);
    if (sourceIndex === -1) {
      return res.status(404).json({
        success: false,
        message: '信息源不存在'
      });
    }

    sourcesConfig.Sources.splice(sourceIndex, 1);
    await fs.writeFile(sourcesPath, JSON5.stringify(sourcesConfig, null, 2));

    res.json({
      success: true,
      message: '信息源删除成功'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 运行研究任务
app.post('/api/topics/:name/run', async (req, res) => {
  try {
    const { name } = req.params;
    const config = await configLoader.loadConfig();
    
    const topic = config.topics.find(t => t.name === name);
    if (!topic) {
      return res.status(404).json({
        success: false,
        message: '主题不存在'
      });
    }

    // 异步运行研究任务
    runResearch(topic, { push: topic.push })
      .then(() => {
        console.log(`研究任务 "${name}" 完成`);
      })
      .catch(error => {
        console.error(`研究任务 "${name}" 失败:`, error.message);
      });

    res.json({
      success: true,
      message: '研究任务已启动'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 获取研究结果列表
app.get('/api/results', async (req, res) => {
  try {
    const projectsDir = path.join(process.cwd(), 'projects');
    
    if (!await fs.pathExists(projectsDir)) {
      return res.json({
        success: true,
        data: []
      });
    }

    const projects = await fs.readdir(projectsDir);
    const results = [];

    for (const project of projects) {
      const projectPath = path.join(projectsDir, project);
      const resultsPath = path.join(projectPath, 'results');
      
      if (await fs.pathExists(resultsPath)) {
        const files = await fs.readdir(resultsPath);
        const markdownFiles = files.filter(file => file.endsWith('.md'));
        
        for (const file of markdownFiles) {
          const filePath = path.join(resultsPath, file);
          const stats = await fs.stat(filePath);
          
          results.push({
            project,
            filename: file,
            path: filePath,
            size: stats.size,
            createdAt: stats.birthtime,
            modifiedAt: stats.mtime
          });
        }
      }
    }

    // 按修改时间降序排序
    results.sort((a, b) => b.modifiedAt - a.modifiedAt);

    res.json({
      success: true,
      data: results
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 获取研究结果内容
app.get('/api/results/:project/:filename', async (req, res) => {
  try {
    const { project, filename } = req.params;
    const filePath = path.join(process.cwd(), 'projects', project, 'results', filename);
    
    if (!await fs.pathExists(filePath) || !filename.endsWith('.md')) {
      return res.status(404).json({
        success: false,
        message: '文件不存在'
      });
    }

    const content = await fs.readFile(filePath, 'utf8');
    
    res.json({
      success: true,
      data: {
        content,
        project,
        filename
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 启动服务器
function start(port = 3000) {
  app.listen(port, () => {
    console.log(`🌐 Web管理界面已启动: http://localhost:${port}`);
  });
}

module.exports = { start, app };