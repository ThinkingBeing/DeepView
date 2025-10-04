const { createApp } = Vue;
const { Menu, MenuItem, Button, Table, Modal, Form, FormItem, Input, Textarea, Select, Option, Switch, Tag, Spin, Popconfirm, Message, Card, Statistic, Space, List, ListItem, ListItemMeta } = ArcoVue;
const { IconHome, IconBook, IconDatabase, IconPlus, IconEdit, IconDelete, IconPlay, IconRefresh, IconFolder, IconMore, IconRight, IconEye, IconDownload, IconPlayArrow } = ArcoVueIcon;

createApp({
    components: {
        'a-menu': Menu,
        'a-menu-item': MenuItem,
        'a-button': Button,
        'a-table': Table,
        'a-modal': Modal,
        'a-form': Form,
        'a-form-item': FormItem,
        'a-input': Input,
        'a-textarea': Textarea,
        'a-select': Select,
        'a-option': Option,
        'a-switch': Switch,
        'a-tag': Tag,
        'a-spin': Spin,
        'a-popconfirm': Popconfirm,
        'a-button-group': ArcoVue.ButtonGroup,
        'a-card': Card,
        'a-statistic': Statistic,
        'a-space': Space,
        'a-list': List,
        'a-list-item': ListItem,
        'a-list-item-meta': ListItemMeta,
        'icon-play-arrow': IconPlayArrow,
        'icon-home': IconHome,
        'icon-book': IconBook,
        'icon-database': IconDatabase,
        'icon-plus': IconPlus,
        'icon-edit': IconEdit,
        'icon-delete': IconDelete,
        'icon-play': IconPlay,
        'icon-file': ArcoVueIcon.IconFile,
        'icon-file-text': ArcoVueIcon.IconFileText,
        'icon-clock-circle': ArcoVueIcon.IconClockCircle,
        'icon-folder': IconFolder,
        'icon-more': IconMore,
        'icon-right': IconRight,
        'icon-eye': IconEye,
        'icon-download': IconDownload
    },
    data() {
        return {
            currentRoute: 'home',
            selectedTopicDetail: null,
            topicDetailVisible: false,
            loading: {
                topics: false,
                sources: false,
                results: false
            },
            
            // 数据
            topics: [],
            sources: [],
            results: [],
            
            // 弹窗状态
            topicModalVisible: false,
            sourceModalVisible: false,
            editingTopic: null,
            editingSource: null,
            
            // 表单数据
            topicForm: {
                name: '',
                prompt: '',
                push: 'feishu',
                enabled: true,
                sources: []
            },
            sourceForm: {
                Name: '',
                Type: '',
                Description: '',
                HowToGetInfo: ''
            },
            
            // 表格列定义
            topicColumns: [
                {
                    title: '主题名称',
                    dataIndex: 'name',
                    width: 200
                },
                {
                    title: '提示词',
                    dataIndex: 'prompt',
                    ellipsis: true,
                    tooltip: true
                },
                {
                    title: '推送方式',
                    dataIndex: 'push',
                    width: 100
                },
                {
                    title: '启用状态',
                    slotName: 'enabled',
                    width: 100
                },
                {
                    title: '信息源',
                    slotName: 'sources',
                    width: 200
                },
                {
                    title: '操作',
                    slotName: 'actions',
                    width: 200
                }
            ],
            sourceColumns: [
                {
                    title: '名称',
                    dataIndex: 'Name',
                    width: 150
                },
                {
                    title: '类型',
                    dataIndex: 'Type',
                    width: 120
                },
                {
                    title: '描述',
                    dataIndex: 'Description',
                    ellipsis: true,
                    tooltip: true
                },
                {
                    title: '获取信息方式',
                    dataIndex: 'HowToGetInfo',
                    ellipsis: true,
                    tooltip: true
                },
                {
                    title: '操作',
                    slotName: 'actions',
                    width: 150
                }
            ]
        };
    },
    
    computed: {
        sourceOptions() {
            return this.sources.map(source => ({
                label: source.Name,
                value: source.Name
            }));
        },
        
        groupedResults() {
            const grouped = {};
            this.results.forEach(result => {
                if (!grouped[result.project]) {
                    grouped[result.project] = {
                        project: result.project,
                        files: [],
                        lastModified: result.modifiedAt
                    };
                }
                grouped[result.project].files.push(result);
                if (result.modifiedAt > grouped[result.project].lastModified) {
                    grouped[result.project].lastModified = result.modifiedAt;
                }
            });
            
            // 对每个项目内的文件按时间倒序排列
            Object.values(grouped).forEach(group => {
                group.files.sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt));
            });
            
            return Object.values(grouped).sort((a, b) => 
                new Date(b.lastModified) - new Date(a.lastModified)
            );
        }
    },
    
    mounted() {
        // 确保currentRoute有正确的初始值
        if (!this.currentRoute) {
            this.currentRoute = 'home';
        }
        this.loadData();
    },
    
    methods: {
        // 导航处理
        handleMenuClick(key) {
            console.log('handleMenuClick called with key:', key);
            this.currentRoute = key;
            this.loadData();
        },
        
        // 数据加载
        async loadData() {
            switch (this.currentRoute) {
                case 'home':
                    await this.loadResults();
                    break;
                case 'topics':
                    await this.loadTopics();
                    await this.loadSources(); // 为了获取信息源选项
                    break;
                case 'sources':
                    await this.loadSources();
                    break;
            }
        },
        
        async loadTopics() {
            this.loading.topics = true;
            try {
                const response = await fetch('/api/topics');
                const result = await response.json();
                if (result.success) {
                    this.topics = result.data;
                } else {
                    Message.error(result.message || '加载研究主题失败');
                }
            } catch (error) {
                Message.error('网络错误：' + error.message);
            } finally {
                this.loading.topics = false;
            }
        },
        
        async loadSources() {
            this.loading.sources = true;
            try {
                const response = await fetch('/api/sources');
                const result = await response.json();
                if (result.success) {
                    this.sources = result.data;
                } else {
                    Message.error(result.message || '加载信息源失败');
                }
            } catch (error) {
                Message.error('网络错误：' + error.message);
            } finally {
                this.loading.sources = false;
            }
        },
        
        async loadResults() {
            this.loading.results = true;
            try {
                const response = await fetch('/api/results');
                const result = await response.json();
                if (result.success) {
                    // 为每个结果加载文件内容
                    const resultsWithContent = await Promise.all(
                        result.data.map(async (item) => {
                            try {
                                const contentResponse = await fetch(`/api/results/${encodeURIComponent(item.project)}/${encodeURIComponent(item.filename)}`);
                                const contentResult = await contentResponse.json();
                                return {
                                    ...item,
                                    content: contentResult.success ? contentResult.data.content : ''
                                };
                            } catch (error) {
                                console.warn('Failed to load content for', item.filename, error);
                                return {
                                    ...item,
                                    content: ''
                                };
                            }
                        })
                    );
                    this.results = resultsWithContent;
                } else {
                    Message.error(result.message || '加载研究结果失败');
                }
            } catch (error) {
                Message.error('网络错误：' + error.message);
            } finally {
                this.loading.results = false;
            }
        },
        
        // 研究主题操作
        showTopicModal(topic = null) {
            this.editingTopic = topic;
            if (topic) {
                this.topicForm = {
                    name: topic.name,
                    prompt: topic.prompt,
                    push: topic.push || 'feishu',
                    enabled: topic.enabled !== false,
                    sources: topic.sources || []
                };
            } else {
                this.resetTopicForm();
            }
            this.topicModalVisible = true;
        },
        
        resetTopicForm() {
            this.topicForm = {
                name: '',
                prompt: '',
                push: 'feishu',
                enabled: true,
                sources: []
            };
            this.editingTopic = null;
        },
        
        async saveTopic() {
            if (!this.topicForm.name || !this.topicForm.prompt || !this.topicForm.sources.length) {
                Message.error('请填写所有必填字段');
                return;
            }
            
            try {
                const url = this.editingTopic 
                    ? `/api/topics/${encodeURIComponent(this.editingTopic.name)}`
                    : '/api/topics';
                const method = this.editingTopic ? 'PUT' : 'POST';
                
                const response = await fetch(url, {
                    method,
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(this.topicForm)
                });
                
                const result = await response.json();
                if (result.success) {
                    Message.success(this.editingTopic ? '更新成功' : '创建成功');
                    this.topicModalVisible = false;
                    this.resetTopicForm();
                    await this.loadTopics();
                } else {
                    Message.error(result.message || '操作失败');
                }
            } catch (error) {
                Message.error('网络错误：' + error.message);
            }
        },
        
        async deleteTopic(topic) {
            try {
                const response = await fetch(`/api/topics/${encodeURIComponent(topic.name)}`, {
                    method: 'DELETE'
                });
                
                const result = await response.json();
                if (result.success) {
                    Message.success('删除成功');
                    await this.loadTopics();
                } else {
                    Message.error(result.message || '删除失败');
                }
            } catch (error) {
                Message.error('网络错误：' + error.message);
            }
        },
        
        async toggleTopicEnabled(topic) {
            try {
                const response = await fetch(`/api/topics/${encodeURIComponent(topic.name)}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        ...topic,
                        enabled: !topic.enabled
                    })
                });
                
                const result = await response.json();
                if (result.success) {
                    await this.loadTopics();
                } else {
                    Message.error(result.message || '更新失败');
                }
            } catch (error) {
                Message.error('网络错误：' + error.message);
            }
        },
        
        async runTopic(topic) {
            try {
                const response = await fetch(`/api/topics/${encodeURIComponent(topic.name)}/run`, {
                    method: 'POST'
                });
                
                const result = await response.json();
                if (result.success) {
                    Message.success('研究任务已启动，请稍后查看结果');
                } else {
                    Message.error(result.message || '启动失败');
                }
            } catch (error) {
                Message.error('网络错误：' + error.message);
            }
        },
        
        // 信息源操作
        showSourceModal(source = null) {
            this.editingSource = source;
            if (source) {
                this.sourceForm = {
                    Name: source.Name,
                    Type: source.Type,
                    Description: source.Description,
                    HowToGetInfo: source.HowToGetInfo
                };
            } else {
                this.resetSourceForm();
            }
            this.sourceModalVisible = true;
        },
        
        resetSourceForm() {
            this.sourceForm = {
                Name: '',
                Type: '',
                Description: '',
                HowToGetInfo: ''
            };
            this.editingSource = null;
        },
        
        async saveSource() {
            if (!this.sourceForm.Name || !this.sourceForm.Type || 
                !this.sourceForm.Description || !this.sourceForm.HowToGetInfo) {
                Message.error('请填写所有必填字段');
                return;
            }
            
            try {
                const url = this.editingSource 
                    ? `/api/sources/${encodeURIComponent(this.editingSource.Name)}`
                    : '/api/sources';
                const method = this.editingSource ? 'PUT' : 'POST';
                
                const response = await fetch(url, {
                    method,
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(this.sourceForm)
                });
                
                const result = await response.json();
                if (result.success) {
                    Message.success(this.editingSource ? '更新成功' : '创建成功');
                    this.sourceModalVisible = false;
                    this.resetSourceForm();
                    await this.loadSources();
                } else {
                    Message.error(result.message || '操作失败');
                }
            } catch (error) {
                Message.error('网络错误：' + error.message);
            }
        },
        
        async deleteSource(source) {
            try {
                const response = await fetch(`/api/sources/${encodeURIComponent(source.Name)}`, {
                    method: 'DELETE'
                });
                
                const result = await response.json();
                if (result.success) {
                    Message.success('删除成功');
                    await this.loadSources();
                } else {
                    Message.error(result.message || '删除失败');
                }
            } catch (error) {
                Message.error('网络错误：' + error.message);
            }
        },
        
        // 工具方法
        formatDate(date) {
            if (!date) return '';
            const d = new Date(date);
            return d.toLocaleDateString('zh-CN', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit'
            });
        },
        
        // 查看研究主题详情
        viewTopicDetail(projectName) {
            const topicData = this.groupedResults.find(result => result.project === projectName);
            const topicInfo = this.topics.find(topic => topic.name === projectName);
            
            if (topicData && topicInfo) {
                this.selectedTopicDetail = {
                    name: projectName,
                    reportCount: topicData.files.length,
                    prompt: topicInfo.prompt || '暂无提示词信息',
                    pushMethod: topicInfo.push || '未设置',
                    enabled: topicInfo.enabled,
                    reports: topicData.files.map(file => ({
                        filename: file.filename,
                        date: file.modifiedAt,
                        size: `${(file.size / 1024).toFixed(1)}KB`,
                        content: file.content
                    }))
                };
                this.topicDetailVisible = true;
            }
        },

        // 关闭主题详情
        closeTopicDetail() {
            this.topicDetailVisible = false;
            this.selectedTopicDetail = null;
        },


        
        // 获取报告标题（从文件名中提取）
        getReportTitle(filename) {
            // 只移除文件扩展名，保留原始文件名
            return filename.replace(/\.(md|txt|json)$/i, '') || '研究报告';
        },
        
        // 获取报告内容预览
        getReportPreview(content) {
            if (!content) return '暂无内容预览...';
            
            // 移除markdown标记和多余空白
            const cleanContent = content
                .replace(/#{1,6}\s+/g, '') // 移除标题标记
                .replace(/\*\*([^*]+)\*\*/g, '$1') // 移除粗体标记
                .replace(/\*([^*]+)\*/g, '$1') // 移除斜体标记
                .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // 移除链接，保留文本
                .replace(/```[\s\S]*?```/g, '') // 移除代码块
                .replace(/`([^`]+)`/g, '$1') // 移除行内代码标记
                .replace(/\n+/g, ' ') // 将换行符替换为空格
                .trim();
            
            // 增加预览字数到500字
            const maxLength = 500;
            return cleanContent.length > maxLength 
                ? cleanContent.substring(0, maxLength) + '...' 
                : cleanContent;
        },

        openReportInNewWindow(file) {
            // 创建新窗口显示完整报告内容
            const newWindow = window.open('', '_blank', 'width=1000,height=800,scrollbars=yes,resizable=yes');
            
            if (newWindow) {
                const reportTitle = this.getReportTitle(file.filename);
                const reportContent = file.content || '暂无内容';
                const parsedContent = this.parseMarkdown(reportContent);
                
                // 生成HTML内容
                const htmlContent = `
                    <!DOCTYPE html>
                    <html lang="zh-CN">
                    <head>
                        <meta charset="UTF-8">
                        <meta name="viewport" content="width=device-width, initial-scale=1.0">
                        <title>${reportTitle} - DeepView</title>
                        <style>
                            body {
                                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
                                line-height: 1.6;
                                color: #333;
                                max-width: 900px;
                                margin: 0 auto;
                                padding: 20px;
                                background-color: #f5f5f5;
                            }
                            .container {
                                background: white;
                                padding: 40px;
                                border-radius: 8px;
                                box-shadow: 0 2px 10px rgba(0,0,0,0.1);
                            }
                            .page-title {
                                color: #1890ff;
                                border-bottom: 2px solid #1890ff;
                                padding-bottom: 10px;
                                margin-bottom: 30px;
                            }
                            .meta-info {
                                background: #f8f9fa;
                                padding: 15px;
                                border-radius: 6px;
                                margin-bottom: 30px;
                                border-left: 4px solid #1890ff;
                            }
                            .content {
                                word-wrap: break-word;
                            }
                            .content h1 {
                                color: #2c3e50;
                                border-bottom: 1px solid #eee;
                                padding-bottom: 8px;
                                margin-top: 30px;
                                margin-bottom: 20px;
                            }
                            .content h2 {
                                color: #34495e;
                                margin-top: 25px;
                                margin-bottom: 15px;
                            }
                            .content h3 {
                                color: #5d6d7e;
                                margin-top: 20px;
                                margin-bottom: 10px;
                            }
                            .content p {
                                margin-bottom: 15px;
                                text-align: justify;
                            }
                            .content ul, .content ol {
                                margin-bottom: 15px;
                                padding-left: 25px;
                            }
                            .content li {
                                margin-bottom: 5px;
                            }
                            .content blockquote {
                                border-left: 4px solid #ddd;
                                margin: 15px 0;
                                padding: 10px 20px;
                                background-color: #f9f9f9;
                                font-style: italic;
                            }
                            .content code {
                                background-color: #f4f4f4;
                                padding: 2px 6px;
                                border-radius: 3px;
                                font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
                                font-size: 0.9em;
                            }
                            .content pre {
                                background-color: #f8f8f8;
                                border: 1px solid #ddd;
                                border-radius: 4px;
                                padding: 15px;
                                overflow-x: auto;
                                margin: 15px 0;
                            }
                            .content pre code {
                                background: none;
                                padding: 0;
                                border-radius: 0;
                            }
                            .content a {
                                color: #1890ff;
                                text-decoration: none;
                            }
                            .content a:hover {
                                text-decoration: underline;
                            }
                            .content hr {
                                border: none;
                                border-top: 1px solid #ddd;
                                margin: 25px 0;
                            }
                            .close-btn {
                                position: fixed;
                                top: 20px;
                                right: 20px;
                                background: #1890ff;
                                color: white;
                                border: none;
                                padding: 10px 20px;
                                border-radius: 4px;
                                cursor: pointer;
                                font-size: 14px;
                                z-index: 1000;
                            }
                            .close-btn:hover {
                                background: #40a9ff;
                            }
                        </style>
                    </head>
                    <body>
                        <button class="close-btn" onclick="window.close()">关闭窗口</button>
                        <div class="container">
                            <h1 class="page-title">${reportTitle}</h1>
                            <div class="meta-info">
                                <strong>文件名：</strong>${file.filename}<br>
                                <strong>修改时间：</strong>${this.formatDate(file.modifiedAt)}
                            </div>
                            <div class="content">${parsedContent}</div>
                        </div>
                    </body>
                    </html>
                `;
                
                newWindow.document.write(htmlContent);
                newWindow.document.close();
            } else {
                this.$message.error('无法打开新窗口，请检查浏览器弹窗设置');
            }
        },

        // 简单的markdown解析器
        parseMarkdown(markdown) {
            if (!markdown) return '暂无内容';
            
            // 预处理：清理多余的空行，保留必要的段落分隔
            let cleanedMarkdown = markdown
                .replace(/\n\s*\n\s*\n+/g, '\n\n')  // 将多个连续空行合并为两个换行
                .replace(/^\s*\n+/, '')  // 移除开头的空行
                .replace(/\n+\s*$/, '');  // 移除结尾的空行
            
            let html = cleanedMarkdown
                // 处理标题（按级别从高到低处理，避免冲突）
                .replace(/^#### (.*$)/gim, '<h4>$1</h4>')
                .replace(/^### (.*$)/gim, '<h3>$1</h3>')
                .replace(/^## (.*$)/gim, '<h2>$1</h2>')
                .replace(/^# (.*$)/gim, '<h1>$1</h1>')
                
                // 处理粗体和斜体
                .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                .replace(/\*(.*?)\*/g, '<em>$1</em>')
                
                // 处理代码块
                .replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
                .replace(/`([^`]+)`/g, '<code>$1</code>')
                
                // 处理链接
                .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>')
                
                // 处理脚注引用
                .replace(/\[\^(\d+)\]/g, '<sup><a href="#fn$1">[$1]</a></sup>')
                
                // 处理引用
                .replace(/^> (.+)$/gim, '<blockquote>$1</blockquote>')
                
                // 处理分割线
                .replace(/^---$/gim, '<hr>');
            
            // 先标记列表项，使用特殊标记避免与段落处理冲突
            html = html.replace(/^[\*\-] (.+)$/gim, '___UL_ITEM___$1___END_UL_ITEM___');
            html = html.replace(/^\d+\. (.+)$/gim, '___OL_ITEM___$1___END_OL_ITEM___');
            
            // 处理换行 - 先处理双换行为段落分隔，但避免在列表项周围添加段落
            html = html.replace(/\n\s*\n/g, '___PARAGRAPH_BREAK___');
            
            // 处理单换行为<br>
            html = html.replace(/\n/g, '<br>');
            
            // 现在处理列表项，将临时标记转换为实际的HTML
            html = html.replace(/___UL_ITEM___(.*?)___END_UL_ITEM___/g, '<li>$1</li>');
            html = html.replace(/___OL_ITEM___(.*?)___END_OL_ITEM___/g, '<li>$1</li>');
            
            // 包装连续的列表项为ul或ol标签
            html = html.replace(/(<li>.*?<\/li>)(\s*<br>\s*<li>.*?<\/li>)*/gs, function(match) {
                // 移除列表项之间的<br>标签
                const cleanMatch = match.replace(/<br>\s*/g, '');
                return '<ul>' + cleanMatch + '</ul>';
            });
            
            // 现在处理段落分隔符，但避免在列表前后添加空段落
            html = html.replace(/___PARAGRAPH_BREAK___/g, function(match, offset, string) {
                const before = string.substring(0, offset);
                const after = string.substring(offset + match.length);
                
                // 检查前后是否是列表或其他块级元素
                const beforeEndsWithBlock = /<\/(ul|ol|h[1-6]|blockquote|pre|hr)>$/.test(before.trim());
                const afterStartsWithBlock = /^<(ul|ol|h[1-6]|blockquote|pre|hr|li)/.test(after.trim());
                
                // 检查前后是否为空内容
                const beforeIsEmpty = before.trim() === '' || before.trim() === '<br>';
                const afterIsEmpty = after.trim() === '' || after.trim() === '<br>';
                
                if (beforeEndsWithBlock || afterStartsWithBlock || beforeIsEmpty || afterIsEmpty) {
                    return ''; // 不添加段落分隔
                }
                
                return '</p><p>';
            });
            
            // 包装连续的blockquote
            html = html.replace(/(<blockquote>.*?<\/blockquote>)(\s*<blockquote>.*?<\/blockquote>)*/gs, function(match) {
                return match.replace(/<\/blockquote>\s*<blockquote>/g, '<br>');
            });
            
            // 如果内容不是以标签开始，则包装为段落
            if (!html.match(/^\s*<[h1-6]|<ul|<ol|<blockquote|<pre|<hr/)) {
                html = '<p>' + html + '</p>';
            }
            
            // 清理多余的空段落和连续的<br>标签
            html = html.replace(/<p>\s*<\/p>/g, '')  // 移除空段落
                      .replace(/<p>\s*<br>\s*<\/p>/g, '')  // 移除只包含<br>的段落
                      .replace(/(<br>\s*){3,}/g, '<br><br>')  // 限制连续<br>标签数量
                      .replace(/<\/ul>\s*<br>\s*<p>/g, '</ul><p>')
                      .replace(/<\/p>\s*<br>\s*<ul>/g, '</p><ul>')
                      .replace(/<p>\s*<br>\s*<ul>/g, '<ul>')
                      .replace(/<\/ul>\s*<br>\s*<\/p>/g, '</ul>')
                      .replace(/<\/h[1-6]>\s*<br>\s*<p>/g, function(match) {
                          return match.replace(/<br>\s*/, '');  // 移除标题后的<br>
                      })
                      .replace(/<p>\s*<\/p>/g, '') // 再次清理空段落
                      .replace(/^<\/p>/, '') // 移除开头的</p>
                      .replace(/<p>$/, '') // 移除结尾的<p>
                      .replace(/^\s*<br>\s*/, '') // 移除开头的<br>
                      .replace(/\s*<br>\s*$/, ''); // 移除结尾的<br>
            
            return html;
        }
    }
}).mount('#app');