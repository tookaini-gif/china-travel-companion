# TripStep · 中国旅行搭子

## 行程智能体：四项增量能力

新增独立「行程智能体」入口，保留现有聊天、点单、地图、账号与蓝色界面。
支持按账号隔离的本浏览器旅行记忆、目标分解与缺项补问、根据路线反馈检查冲突并调整，以及用户确认后生成日历提醒。

未配置 API 时可保存条件、拆解任务，并用明确标记的手动交通估算完成时间检查和日历导出；不会虚构地图查询、出票或支付成功。
配置现有 `AMAP_KEY` 并重启服务后，新增模块可复用原地图工具核验起终点及最多三家午餐候选的两段交通。
新规划层采用可检查的规则与工具工作流，不依赖额外 LLM 调用；原聊天的模型配置方式不变。

接入步骤、能力边界与比赛演示流程见 [行程智能体说明](docs/trip-agent.md)。

## 2026-12-08 账号功能

本次从 GitHub `main`（`f1052d16`）新建独立分支，使用本地 `携程旅行AI_UI_V6_1_20261003/trip觅食队_中国旅行搭子/hackathon/frontend` 的蓝白 UI。
品牌标题改为 TripStep，顶部增加账号入口，支持邮箱注册、登录、退出和刷新后恢复登录。
五个原有后端业务文件、前端旅行请求/对话/地图/菜单逻辑没有修改；匿名用户仍可使用原功能。协作者分支不参与本次修改。

账号由独立 `backend/auth.py` 提供，`app.py` 在静态文件挂载前注册路由：

| 接口 | 用途 |
| --- | --- |
| `POST /api/auth/register` | 昵称、邮箱和密码注册，成功后自动登录 |
| `POST /api/auth/login` | 邮箱与密码登录 |
| `GET /api/auth/me` | 查询当前用户；未登录返回 `user: null` |
| `POST /api/auth/logout` | 撤销当前会话并清除 Cookie |

密码为 10–128 字符，使用每用户独立随机盐的 PBKDF2-SHA256（600,000 次）保存。
会话有效期 7 天，使用 HttpOnly、SameSite=Lax Cookie，数据库只保存会话令牌的哈希；退出后令牌立即失效。
账号接口独立校验同源并限制登录/注册尝试次数，不改变原旅行接口的访问方式。

### 运行与存储

原启动方式仍为 `uvicorn app:app --host 0.0.0.0 --port $PORT`，无新增生产依赖。
默认数据库为 `data/tripstep-auth.sqlite3`，首次注册时自动创建；数据库及测试产物已排除出 Git。

- `TRIPSTEP_AUTH_DB`：可选，指定 SQLite 文件的完整路径。
- `TRIPSTEP_AUTH_COOKIE_SECURE`：生产环境可设为 `true` 强制 HTTPS Cookie；默认 HTTPS/公网主机启用，HTTP localhost 开发关闭。
- `TRIPSTEP_AUTH_ORIGINS`：可选，逗号分隔的完整同站开发源；默认仅同源，跨站浏览器请求始终拒绝。Vite 为 `/api/auth` 单独保留 Host，无需此设置。

**线上账号持久化需要持久磁盘。** 现有 Render Free 配置未配置持久磁盘，重部署或实例替换可能清空本地数据库。
正式存储账号前，应配置持久磁盘并将 `TRIPSTEP_AUTH_DB` 指向该磁盘（例如 `/var/data/tripstep-auth.sqlite3`），并安排备份。本次不修改现有 Render 服务或协作者的部署配置。
本功能不发送验证邮件，也未包含找回密码或对话云同步。

### 验证

```sh
pip install -r requirements.txt httpx
python -m unittest discover -s tests -p test_auth.py -v
cd frontend
pnpm build:deploy
```

已通过账号接口测试，以及 320/360/390/1024/1440px 浏览器检查：真实注册、登录、错误密码、退出撤销、刷新恢复、跨源拒绝。
匿名旅行卡片使用固定响应检查前端兼容性；未调用付费模型或地图 API。

以下保留原部署说明及历史记录；当前分支不再加载暖色主题。

## 2026-10-30 最终版与界面更新

以 `trip觅食队/技术实现` 中的最终版为基线，已核对五个后端业务文件与原部署版本一致。
本次加入完整可编辑前端源码，界面采用奶油色背景、焦糖橙交互、旅行照片卡片与中英文首页文案；增加照片卡片的上一张/下一张按钮。
原有 AI 对话、菜单翻译、地图及多语言设置逻辑保持原有实现。

### 后续修改界面

前端源码位于 `frontend/src`，暖色主题集中在 `frontend/src/warm-ui.css`。
使用 Node.js 22.12+ 或 24 与 pnpm 11，在 `frontend` 目录执行：

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开开发地址可查看手机/平板预览；URL 加 `?embedded=1` 可直接查看自适应产品界面。
修改完成后执行 `pnpm build:deploy`，将编译产物写入仓库根目录 `static`，再提交源码和静态文件。
Render 继续使用下面的 Python 启动配置，无需增加 Node 构建步骤。

验证记录：前端生产构建通过；360px、390px、1024px、1440px 布局及卡片翻页、语言切换、设置保存、输入框交互已检查。
这些检查不代表真实模型和地图服务联调通过，在线功能仍依赖 Render 的环境变量和服务状态。

此目录是独立云端部署包，前端构建文件及后端业务代码与现有项目一致。
不包含 .env、模型密钥、地图密钥、日志或测试照片。

## GitHub 上传

创建空仓库 china-travel-companion。点击 Add file → Upload files。
上传本目录中的 app.py、requirements.txt、render.yaml、README.md、backend 和 static。
必须保留 backend 和 static 文件夹结构，不要把整个部署目录作为一层子目录上传。
不要上传原项目的 .env，也不要直接上传 ZIP；GitHub 不会自动解压。

## Render 创建服务

New → Web Service → 连接 GitHub → 选择新仓库。
Language：Python 3
Root Directory：留空
Build Command：pip install -r requirements.txt
Start Command：uvicorn app:app --host 0.0.0.0 --port $PORT
Instance Type：Free
Health Check Path：/api/health

Environment 中添加：
PYTHON_VERSION=3.11.11
LLM_BASE_URL=https://open.bigmodel.cn/api/paas/v4/
LLM_MODEL=glm-4.5-flash
MENU_OCR_MODELS=glm-4.5v:fast,glm-4.6v-flash:fast,glm-4.1v-thinking-flash
MENU_TRANSLATE_MODEL=glm-4.5-air
LLM_API_KEY=从原项目 backend/.env 复制自己的值
AMAP_KEY=从原项目 backend/.env 复制自己的值

密钥仅填写在 Render Environment 页面，不提交到 GitHub。
也可以使用 New → Blueprint，让 render.yaml 自动设置配置。

## 部署后确认

等服务状态为 Live，打开 Render 提供的 https://实际服务名.onrender.com。
首页会自动进入产品界面。验证日期查询、AI 对话、菜单翻译和地图。
确认公网功能后即可关电脑。免费服务闲置 15 分钟会休眠，下次访问可能等待约一分钟。
模型和地图 API 费用、额度仍由各服务账户承担。
