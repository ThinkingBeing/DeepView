# Deep View - 研究主题分析工具

一个Node.js命令行工具，用于研究主题分析和内容推送到飞书/微信等平台。

## 功能特性

- 🔍 **智能研究分析**: 使用Claude AI进行深度主题研究
- 📋 **批量处理**: 支持从JSON配置文件批量运行多个研究主题
- 🚀 **多平台推送**: 支持推送到飞书、微信等平台
- ⚙️ **灵活配置**: 支持命令行参数和JSON配置文件两种方式
- 🔄 **向后兼容**: 完全兼容原有的命令行使用方式

## 安装

```bash
npm install
```

## 使用方法

### 1. 单个主题研究（向后兼容）

```bash
# 直接运行单个主题
node src/cli.js "如何让Agent运行结果更准确"

# 使用run命令
node src/cli.js run "前端性能优化最佳实践" --push feishu
```

### 2. 批量主题研究（新功能）

#### 初始化配置文件

```bash
# 创建默认配置文件
node src/cli.js init-config

# 创建自定义配置文件
node src/cli.js init-config --file my-topics.json
```

#### 批量运行

```bash
# 运行所有启用的主题
node src/cli.js batch

# 使用自定义配置文件
node src/cli.js batch --config my-topics.json

# 运行特定主题
node src/cli.js batch --topic "如何让Agent运行结果更准确"

# 覆盖推送类型
node src/cli.js batch --push wechat
```

### 3. 配置管理

```bash
# 查看可用的配置文件
node src/cli.js config

# 查看帮助信息
node src/cli.js --help
node src/cli.js batch --help
```

## 配置文件格式

配置文件位于 `config/` 目录下，使用JSON格式：

```json
{
  "topics": [
    {
      "name": "如何让Agent运行结果更准确",
      "description": "研究提升AI Agent准确性的方法和技巧",
      "push": "feishu",
      "enabled": true
    },
    {
      "name": "前端性能优化最佳实践",
      "description": "探索现代前端应用的性能优化策略",
      "push": "feishu",
      "enabled": true
    },
    {
      "name": "微服务架构设计模式",
      "description": "分析微服务架构的设计原则和实践",
      "push": "wechat",
      "enabled": false
    }
  ],
  "defaultPush": "feishu"
}
```

### 配置字段说明

- `topics`: 研究主题数组
  - `name`: 主题名称（必填）
  - `description`: 主题描述（可选）
  - `push`: 推送类型，支持 `feishu` 或 `wechat`（可选）
  - `enabled`: 是否启用此主题，默认为 `true`（可选）
- `defaultPush`: 默认推送类型（可选，默认为 `feishu`）

## 命令参考

### 主命令

```bash
node src/cli.js [topic] [options]          # 向后兼容模式
node src/cli.js run <topic> [options]      # 运行单个主题
node src/cli.js batch [options]            # 批量运行主题
node src/cli.js config                     # 配置文件管理
node src/cli.js init-config [options]      # 初始化配置文件
```

### 选项参数

- `-p, --push <type>`: 推送类型（feishu, wechat）
- `-c, --config <file>`: 指定配置文件名
- `-t, --topic <name>`: 指定运行特定主题
- `-f, --file <name>`: 指定创建的配置文件名
- `-V, --version`: 显示版本号
- `-h, --help`: 显示帮助信息

## 项目结构

```
deep_view/
├── config/                 # 配置文件目录
│   ├── research.json      # JSON Schema定义
│   ├── topics.json        # 主配置文件
│   └── topics.example.json5 # 示例配置文件
├── src/
│   ├── cli.js             # CLI入口文件
│   ├── config-loader.js   # 配置文件加载器
│   ├── run.js             # 研究执行逻辑
│   ├── push.js            # 内容推送逻辑
│   └── pushers/           # 推送器实现
├── projects/              # 研究项目输出目录
├── template/              # 项目模板文件
└── test/                  # 测试文件
```

## 环境配置

确保已正确配置以下环境变量或配置文件：

- 飞书应用配置（App ID、App Secret等）
- Claude AI API配置
- 其他推送平台的相关配置

## 更新日志

### v1.1.0
- ✨ 新增JSON配置文件支持
- ✨ 新增批量研究主题功能
- ✨ 新增配置文件管理命令
- ✨ 保持完全向后兼容
- 🐛 修复title提取的转义字符问题

### v1.0.0
- 🎉 初始版本发布
- ✨ 支持单个主题研究
- ✨ 支持飞书、微信推送

## 许可证

MIT License