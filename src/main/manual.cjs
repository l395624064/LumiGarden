'use strict';

const {sampleConfig,configFor,validateConfig}=require('./extensions/extensions.cjs');
const {registry}=require('./extensions/extension-package.cjs');
const {templates}=require('./search/crawler.cjs');
const {version}=require('../../package.json');
const {defaults:sceneDefaults}=require('./extensions/scene-config.cjs');

const code=(value,lang='json')=>'\x60\x60\x60'+lang+'\n'+(typeof value==='string'?value:JSON.stringify(value,null,2))+'\n\x60\x60\x60';
const list=(...rows)=>rows.map(row=>'- '+row).join('\n');
const example=(type,item)=>code(validateConfig(configFor(type,[item])));

function studioTemplate(){
  return configFor('scenes',[{
    id:'coast-cinema',name:'海边放映间',model:'studio',fov:48,
    studio:{eye:[0,1.5,3.2],target:[0,1.6,0],background:'#658aa0',screens:[{at:[0,1.6,0],width:3.4}],
      objects:[
        {shape:'box',at:[0,-.1,2],size:[6,.2,6],color:'#605148'},
        {shape:'box',at:[0,1.6,-.14],size:[3.7,2.2,.15],color:'#162434'},
        {shape:'box',at:[0,-.36,-5],size:[35,.1,25],color:'#488795'}
      ]}
  }]);
}

function manualSections(){
  const chapters=[];
  const guide=(topic,name,...paras)=>{chapter(name,...paras);chapters.at(-1).topic=topic;};
  const chapter=(name,...paras)=>chapters.push({title:String(chapters.length+1).padStart(2,'0')+'  '+name,text:paras.join('\n\n')});
  chapter('扩展制作 · 先选交付方式',
    '光影箱庭 · LumiGarden '+version+'。面向作者和 AI 助手。应用版本独立于配置格式，以下扩展使用数字版本 1。可在「设置 → 使用手册」搜索字段名，复制章节或单独复制示例。',
    '源码公开版使用用户添加的网站和本地扩展。示例中的空地址需填写后使用。',
    '从五个功能页点击「手册」可直达对应模板，在扩展中心点「打包手册」可查看统一规范。你可以自己创作，也可以让自己的 AI 直接阅读使用手册，按模板制作。创作与打包 Skill 都是可选助手。',
    '请将需求和本地手册交给自己的 AI，或者按模板手写。导入前必须逐项核对。',
    '### 从需求找到对应章节',
    list('编写站内搜索与详情采集规则 → 搜 sites.json，使用获准访问的页面验证。',
      '调整现有模型的机位、雨量、灯光和屏数 → 搜 scenes.json，交付场景 ZIP。',
      '新建独立空间或重排屏幕 → 搜「沉浸式观影 · scenes.json」，选 studio 模板。需要新增脚本式交互时再看「原创三维」，交付工程源码与验证记录。',
      '给搜索页加看板娘底图、给卡片或小窗加动效 → 搜 skins.json，交付皮肤 ZIP。',
      '分享网络收藏中的影片卡片 → 搜 favorites.json。分享前核对网址和提取码。',
      '制作电影榜单或分享卡包 → 搜 charts.json。',
      '整理作者作品、跨站播放或读取浏览器采集组 → 搜「片单库」或 playlists.json。',
      '只带走一部分内容、处理同名冲突 → 搜「批量导出」。',
      '替换官方三维贴图、发布在线皮肤或互动桌宠 → 搜「在线资源」，由发布者负责签名。'),
    '### 给 AI 的任务单',
    '请先说明需求对应的交付方式。选用当前手册中的完整示例，保留字段类型和 format。无需安装 Skill，可以直接按「共创」章节使用内置 asset 打包。只用我提供或可合法使用的素材，缺少素材时列出待补项。使用新 id 和新输出路径，打包后执行 verify、unpack，并在软件中检查实际效果。交付时附配置源文件、ZIP、验证结果、适用模型与已知限制。未执行的步骤请明确标注。不要读取用户资料目录、写入凭据或携带个人历史记录。',
    '### 第一次验证',
    '先按下一节用原样模板跑一遍打包与导入。再复制目标章节的示例，每次只改一组参数。检查打包结果和软件画面，两项都通过后再分享。');
  chapter('CLI · 离线制作和验证',
    '在安装目录打开 PowerShell。路径含空格时加引号。以下命令假设当前目录可写，若无写入权限，请给输入输出文件指定自己的工作目录。Windows 图形程序的控制台输出可能不可见，建议指定输出文件，等待生成后再执行下一条。',
    code(['& ".\\LumiGarden.exe" --lg help',
    '& ".\\LumiGarden.exe" --lg manual manual.md',
    '& ".\\LumiGarden.exe" --lg template sites sites.json',
    '& ".\\LumiGarden.exe" --lg template scenes scenes.json',
    '& ".\\LumiGarden.exe" --lg template skins skins.json',
    '& ".\\LumiGarden.exe" --lg template favorites favorites.json',
    '& ".\\LumiGarden.exe" --lg template playlists playlists.json',
    '& ".\\LumiGarden.exe" --lg template charts charts.json',
    '& ".\\LumiGarden.exe" --lg pack scenes.json example.zip',
    '& ".\\LumiGarden.exe" --lg verify example.zip report.json',
    '& ".\\LumiGarden.exe" --lg unpack example.zip checked.json'].join('\n'),'powershell'),
    '### 怎样判断成功',
    '先选一种模板编辑，保存为 UTF-8 JSON。示例以 scenes.json 为输入。report.json 中 type 应为 scenes，version 为 1，count 与条目数相同。打开 checked.json 对照 id、屏数和机位。解包后多出默认字段、颜色转为小写是正常的。',
    '### 源码版与自动化',
    '源码版进入项目根目录，用 node src/main/cli.cjs 替代 & ".\\LumiGarden.exe" --lg。退出码 0 表示成功，错误返回非零。CLI 只处理本地文件，不会启动搜索或安装扩展。',
    list('manual [out.md] 导出使用手册。template <type> [out.json] 生成模板。unpack <package.zip> [out.json] 输出校验后的配置。省略输出路径时打印正文。',
      'template studio 生成独立三维放映间。template meta 生成公开信息模板。asset <config.json> <meta.json> <out.zip> 生成包含署名的四文件 ZIP，详见「共创」。',
      'pack <config.json> [out.zip] 仅创建兼容的两文件备份。省略输出路径时在配置文件旁自动命名。',
      'inspect 和 verify 都接受 <package.zip> [out.json]，返回 type、name、version、count、id。id 为配置摘要，区别于每个条目的 id。',
      '输出路径必须指向新文件。遇到「输出文件已存在」时更改输出名即可。'));
  guide('pack','共创 · 从草稿到四文件资产包',
    '手写、AI 按手册编写和 Skill 生成的配置遵循相同的四文件规范。旧版两文件备份仍可校验导入，转为新包时先解出原配置，再补齐署名和用途，重新打包并回读。',
    '从五个功能页点击「手册」可直达对应模板，在扩展中心点「打包手册」可查看统一规范。你可以自己创作，也可以让自己的 AI 直接阅读使用手册，按模板制作。创作与打包 Skill 都是可选助手。',
    '请将需求和本地手册交给自己的 AI，或者按模板手写。导入前必须逐项核对。',
    '### 第一步　先做内容',
    list('场景先验机位、各个屏幕和动画。皮肤检查底图、边框及不同窗口宽度下的可读性。网站库默认不启用，使用真实授权来源验证搜索、解析、播放，勿包含登录凭据。',
      '片单核对原作者作品数量、去重和接播。热榜按顺序核对作品编号，确认卡包与展开后的排名一致。视频原作者、榜单整理者、制包人各自署名，不相互代替。',
      '把对应章节「复制示例」中的配置保存为 config.json。也可以用安装目录下的 template 命令生成文件。填写 meta.json 时改掉所有演示信息，未确认的署名先向作者询问。'),
    '### 第二步　任选一种方式打包',
    '手写或直接交给 AI 时，在 beta.54 或更新版本的安装目录运行以下 PowerShell 命令，无需安装 Node.js 或 Skill。下例生成原创观影空间。可把 studio 替换为 scenes、skins、sites、playlists 或 charts。使用新的输出名，每步完成后再执行下一步。已有 config.json 时跳过第一条。',
    code(['& ".\\LumiGarden.exe" --lg template studio config.json',
      '& ".\\LumiGarden.exe" --lg template meta meta.json',
      '# 先编辑 config.json 与 meta.json，再执行下面两条命令',
      '& ".\\LumiGarden.exe" --lg asset config.json meta.json 作品.zip',
      '& ".\\LumiGarden.exe" --lg verify 作品.zip report.json'].join('\n'),'powershell'),
    'config.json 用 UTF-8 JSON。顶层 format 为 lumigarden- 加类型名，version 固定为数字 1，类型同名数组非空。每包只放一种类型。个人网络收藏沿用兼容备份。运行成功后，在 report.json 中核对 manifest.version 为 2、type、count 与 properties.authors，顶层 version 为配置版本 1。',
    '### 公开信息模板 meta.json',
    list('name 是资产名，最多 100 字。packageId 最长 96 个字符，小写英文字母开头，可用小写字母、数字、点、短横线和下划线分段。更新时保留 packageId，增加 releaseVersion。版本如 1.0.0。minAppVersion 最低 2.0.0-beta.52，若使用后续新增能力则填实际所需版本。',
      'properties.authors 支持 1 至 64 位作者，每位必填 name，可选 role 和公开 HTTPS 主页 homepage。姓名与分工各最多 80 字，主页去掉参数和片段。仅在本地试做时可用「本地未署名」。',
      'properties 内的 summary 最多 240 字，usage 最多 320 字。features、requirements 各 1 至 24 项，每项最多 240 字。无额外条件时填写 ["无额外要求"]。可选 tags 为 1 至 16 个标签，每个最多 32 字。使用单行纯文本，不填私人路径、联系方式、账号或登录信息。'),
    '### 使用随附工具的另一种做法',
    '若选择创作 Skill，可复制打包目录下的 assets/meta.json，替换署名及用途。在解压后的两个目录旁放置 config.json 和 meta.json，使用 Node.js 22.15 或更高版本运行下列命令。两种途径遵循相同的四文件规范，任选其一即可。',
    code(['node lumigarden-pack/scripts/pack.cjs --config config.json --meta meta.json --out my-asset.zip','node lumigarden-pack/scripts/pack.cjs --check my-asset.zip'].join('\n'),'powershell'),
    '### 成品 ZIP 如何组织',
    list('manifest.json 登记包标识 packageId、类型、名称、资源版本 releaseVersion、最低软件版本 minAppVersion、条目和三个文件的摘要。新版格式号为 2。修改同一作品时保留标识并更新资源版本。',
      'config.json 保存实际使用的配置。内部格式版本仍为 1，单包单类型。后面各章提供示例。',
      'properties.json 保存 authors、简介 summary、功能列表 features、适用位置 usage、使用条件列表 requirements 和可选标签 tags。软件按类型确定打开位置。公开署名不代表官方认证。',
      'README.md 自动生成，方便接收人了解用途、作者、条件和安装步骤。四个文件均在 ZIP 根目录。摘要或文件不符时拒绝导入。'),
    '### 第三步　分开验收本地和投稿',
    '本地测试只需在 beta.52 或更新版本导入 ZIP。先核对署名和用途，逐项确认是否覆盖，再检查实际效果。安装记录可再次展开查看。应用批量导出和早期 CLI 的 pack 用于兼容备份，备份不保留共创署名。如需发布更新，保留原始草稿和作者文件。',
    '投稿另备预览图片和 evidence.json，放在 ZIP 外。每次只提交一项。preview 填同目录 PNG、JPEG 或 WebP 文件名，最大 8 MiB、宽高不超过 4096。rights 填素材来源与分发许可，acceptance 填验收记录字符串数组，记录版本、步骤、结果和限制。可选地用打包 Skill 的 references/submission.md 与配套命令预检。运行 node lumigarden-pack/scripts/pack.cjs --check my-asset.zip --submission evidence.json。每次投稿一项资源，可包含一整份片单或一个完整榜单。此检查只验证本地材料。账号绑定、身份核验和正式审核由后续商城服务负责。');
  chapter('ZIP · 清单、命名与导入',
    '下面介绍旧版兼容备份。新版创作包请按「共创」章节制作。',
    '兼容备份名称为 LumiGarden-{Sites|Scenes|Skins|Favorites|Playlists|Charts}-{名称}-v1-YYYYMMDD-HHmmss.zip。时间使用本地时间。文件名中的名称最多 48 个字符，特殊路径字符会被替换。安装依据清单和配置内容，允许重命名。新包使用 lumigarden 前缀，旧版 magnet-hunter 格式仍可导入。',
    '兼容备份的 ZIP 根目录恰好放两个 UTF-8 JSON，分别为 manifest.json 和与 type 同名的 sites.json、scenes.json、skins.json、playlists.json、charts.json 或 favorites.json 中的一个。下面是网站示例经过 pack 生成的清单。',
    code({format:'lumigarden-extension',version:1,type:'sites',name:'示例影库',items:[]}),
    '配置顶层只含 format、version 和类型同名的非空数组。format 为 lumigarden- 加类型名。清单最大 4 MiB，name 最长 100 字。网站 ZIP 最大 8 MiB、配置最大 5 MiB。场景、皮肤、片单和收藏 ZIP 各最大 48 MiB、配置最大 64 MiB。旧版场景目录另有 8 MiB 的 ZIP 限额。使用 pack 生成，发布到商城时不加目录、脚本、外部素材、密码或额外文件。',
    '场景和皮肤条目的 id 限 1 至 40 位，匹配 ^[a-z][a-z0-9_-]{0,39}$。同包同类 id 唯一，避开内置 id、constructor 和 prototype。建议用作者缩写和主题组成，如 studio-mist。name 为去掉首尾空白后 1 至 36 个纯文本字符。不要带链接、标签、双斜线、控制或隐藏格式字符。',
    '### 身份登记',
    'items 与包内配置条目同序。id 对片单、热榜卡包、场景和皮肤取原编号，对网站取网址的摘要，对影片取排序后首个识别键的摘要。sha256 来自整条规范化 JSON。对象键顺序不影响摘要，数组顺序会影响。生成逻辑见 extension-package.cjs 的 registry。旧包没有 items 时依配置推导身份。出现「身份登记与配置不符」请用原配置重新 pack，修改 ZIP 内的文件会使登记失效。摘要用于核对内容，不能证明发布者身份。');
  chapter('批量导出 · 预检与覆盖',
    '### 选择要分享的条目',
    list('在片单库、豆瓣热榜、网站库、沉浸式观影、换肤或个人影片库的网络存储页点「批量导出」。只导出一项也在此处勾选。若收藏已锁定，请先解锁。',
      '一键导出全部会导出本次弹窗中可导出的全部条目，包含被名称筛选暂时折叠的项。全选当前和清空当前只影响匹配项。导出所选会保留先前的勾选，清除筛选并复核数量后再保存。',
      '全局隐藏的私人内容会被排除。关闭隐藏后可导出私人条目。ZIP 没有密码保护，分享前用 unpack 检查内容。'),
    '### 在扩展中心导入本地 ZIP',
    '打开顶栏「扩展中心」，在页面上方点「导入扩展」选择本地 ZIP，也可把文件拖入导入区。点「已安装」展开安装记录。',
    '豆瓣热榜、随心看和片单库默认放在搜索首页。点入口右侧的图钉，就能把它固定到「个人影片库」左侧。再点图钉可移回首页。「设置 → 导航管理」也能逐项调整或恢复默认，修改立即保存在本机。',
    '安装完成后，NEW 会从资源卡飞向主导航。进入相应页面后，如有二级入口，NEW 会继续飞到该入口。片单和热榜卡包默认先提示「搜索」，打开首页后再飞向对应入口。入口固定后，NEW 直接飞到顶部对应按钮。窄窗口中收起的工具会先提示「更多」，展开后再指向具体工具。网络收藏从「个人影片库 → 网络存储」进入。场景、网站和皮肤分别到「沉浸式观影」「网站库」「换肤」查看。取消、跳过、未写入的重复项及仅保存到磁盘的创作 Skill 不产生新增提示。',
    '一次可选择或拖入 1 至 64 个 ZIP，整批压缩与解压后数据各不超过 128 MiB，规范化配置合计最多 96 MiB。不要用符号链接作为输入，JSON 同一对象不允许重复键。网站按网址去掉 # 片段后匹配，片单、热榜卡包、场景和皮肤按各自的 id 匹配，收藏看来源网页、影片编号或磁链哈希。标题相同也可能是不同条目。同批较早的条目也参与比对。',
    list('新增默认添加，可以跳过。重复或冲突默认保留原版，可逐项改为覆盖。相同内容不会重复写入。冲突行列出差异字段，请检查后再确认导入。',
      '覆盖网站时会替换整套采集方案及登录入口，保留原网站内部 id 与本机私人标记。若要兼顾双方规则，先备份再编辑合并。旧版网站库 JSON 通过「导入配置」单独合并。',
      '无效包显示原因。一条影片匹配多条记录时请先核对来源和编号。存在隐藏项匹配时按提示调整范围或取消隐藏再检。',
      '确认前不会安装。取消、重新选择文件、超过 10 分钟或本机数据已变化时应重新预检。确认后核对每包写入数量。'));
  guide('charts','豆瓣热榜 · 卡包与 charts.json',
    '按原榜次序核对作品编号与片名，重名作品再核对年份。缺失的可选字段留空，直接省略对应键，禁止猜测评分、奖项或外部链接。必填项缺失的条目先单列待核对。',
    '「豆瓣热榜」打开后先显示榜单卡包。每包预览前三名，点击后按排名依次展开影片。实时热门电影、一周口碑电影榜、Top 250、正在上映和即将上映按来源的完整榜单展示。常规分类展示精选前 10 部。悬停剧照可放大预览，点「搜相似」会在已启用的网站中搜索片名。资料按需读取，获奖和提名分开标注，只展示能对应到影片的资料链接。',
    '在扩展中心导入卡包 ZIP。安装后跟随 NEW 进入「搜索 → 豆瓣热榜」，新卡包排在最前，首次成功展开后消除标记。可在卡包列表顶部批量导出已安装的卡包。',
    '### 制作卡包',
    '模板为 lumigarden-charts，version 为 1。每包的 id 采用 chart- 前缀，后接小写字母、数字或短横线，首个字符须为字母或数字。总长最多 80 位。name 为不超过 100 字的名称。items 按展示名次排序，每个卡包收录 1 至 250 部作品。更新同一个榜单时保留原 id，独立制作时请换成新的 id。',
    '每部作品必填豆瓣影片数字编号 id（字符串）与片名 title。可选 subjectType（movie 或 tv）、年份 date、地区 region、评分 rating、评分人数 ratingCount、类型 tags、演员 actors、海报 cover 和剧照 images。图片只填模板中的图床编号和相对路径。不要填网站地址、临时参数、播放源或登录信息。',
    '卡包保留制作时的顺序与评分。只显示本地已提供的影片资料。批量 ZIP 可含多个卡包。按「共创」章节将 charts.json 作为配置打包后运行 verify，用扩展中心预检。下例只截取示例卡包前三部。',
    code(configFor('charts',[{...sampleConfig('charts').charts[0],items:sampleConfig('charts').charts[0].items.slice(0,3)}])));
  guide('playlists','片单库 · 作品采集与 playlists.json',
    '本地允许保留部分片单，缺项清单单独保存在 ZIP 外，写清已收录数、缺项和原因。投稿前须补齐，或明确标为「精选」，在片单名和简介说明选取范围，不能标为全集。',
    '从搜索首页或已固定的顶部入口打开「片单库」。顶部片单名可横向滚动或用两侧箭头翻页。点星标收藏，再用「全部 / 星标」筛选。未读片单优先显示，其余可按导入时间、作品数量或名称排序。进入片单库会消除入口 NEW，点开具体片单才会消除该片单的 NEW。主片按列表顺序接播，支持切换画质和精简模式。原站不提供播放结束通知时，请点下一部。',
    '通过扩展中心选择片单 ZIP。核对预检列表后确认，遇同一片单 ID 可选保留或覆盖。片单库顶部的下载图标可批量导出。片单允许混合多个网站，保存作品网址及展示信息，不保存视频、登录凭据和个人星标。只分享自己有权公开的链接。',
    '在内置浏览器打开作者主页或单个作品页，点右侧「片单库采集 → 建组」。用「采集」把当前页存入指定组。在「管理」里可移除、移组、建组、删组。删除组不会删除已导入的片单。采集组保存在本机的 playlist-capture.json，选择「复制给 AI」即可把读取该组的指令粘贴给本机 AI。',
    '手写或让 AI 依照下方模板整理公开作品页即可。若想自动采集，可在商城的「创作 Skill」下载并解压片单库 Skill，按 AI 工具说明保留 lumigarden-playlist 和 lumigarden-pack 两个同级目录。把作者页链接或「复制给 AI」的指令发给 AI，要求它核对逐页作品数、去重并提供 ZIP 与核对报告。遇到登录或验证时由本人操作。若报告中 complete 或 verified 为 false，请核对缺项。选择生成的作品片单 ZIP 导入，创作 Skill 的安装包应留给 AI。',
    '片单格式为 lumigarden-playlists，version 为 1。每个片单含 id、name、items。id 用英文字母或数字开头，允许短横线，最长 80 位。名称最长 100 字。每项必填 title 和公开的 HTTP(S) 作品页 url，可选 author、cover 和以秒为单位的 duration。同一片单不可重复网址，每包合计上限 30000 部。勿放入临时签名地址或带授权参数的链接。',
    code(sampleConfig('playlists')),
    '选用 Skill 时可运行 node scripts/create.cjs --name "周末片单" --output "config.json" --url "作者主页网址"。使用采集组时改用 --group "我的收藏" 替换 --url 及其网址。自动访问需要 Node.js 22.15 或更高版本及 Electron 45。两种方式都将配置按「共创」一节打包，抽查首、中、尾作品和接播。');
  guide('sites','个人网站库 · sites.json',
    '添加网站时填写网址即可。编辑网站时，未修改的预设自动补全搜索和解析规则。原有自定义方案保留原设置，也可勾选「自动补全」。取消勾选可在高级设置中逐项调整。',
    '优先读取站内搜索，识别海报、文字列表、封面、影片资料和播放页。通用站点可以在首页按标题补搜。资料不足时按需深入检查。登录和验证需要本人完成。',
    '制作网站包时可为单个方案设置 autoRules，true 表示自动补全，false 表示只用原规则。省略时仅对未修改的默认预设开启。专用接口独立运行，自动补全不启用仅高清、仅字幕或只留最大等筛选。',
    '未实播的站点一律标为「待验收」。在验收记录里逐项注明检索、分页、封面、解析和实播结果。受限时说明原因，只有画面解码且播放进度持续推进才可记为实播通过。',
    code(sampleConfig('sites')),
    '网站必填 name、url、profiles。url 用完整 HTTP(S) 地址。profiles 至少一项，每项必须有 name 和非空 templates。网站和方案均可设置布尔值 enabled，省略时启用。示例域名仅说明结构，默认关闭，替换后在本机启用试搜。导入时重新生成内部 id。',
    '可选 loginUrl 为本站 HTTPS 固定入口或相对路径，最长 2048 字符，不要带登录回调、账户口令、签名或临时授权参数。search 留空可用自动识别或表单。填写时指向同站且包含 {q}，软件负责关键词编码。recent 用于随心看，须同源且不含 {q}，最长 4096 字符。wait 为渲染等待毫秒数，0 至 15000 的整数，省略取 1000。include、exclude 为字符串数组。',
    '搜索地址留空时优先使用可见搜索框。折叠表单须有同源 GET 搜索地址、带名称的 search 输入框和可见提交按钮，且不能携带额外字段。没有可用表单时会跟随一次明确的同源搜索入口。站内脚本要求新开窗口时，只有与刚提交的关键词一致、同源且路径明确、参数受限的搜索地址才会交回检索任务，其余弹窗均被拦截。开启 online 时可识别同作品的公开分集链接。每集使用独立的公开地址，标题建议使用「第 2 集」或「EP 2」，清晰度请写成「720p」等形式。搜索和网络收藏卡片统一使用「光影播放」。同一影片有多个可识别集号时，点底部数字方格即可在独立小窗播放对应集。优先使用可用的视频直链或嵌入播放器。仅提供网页播放器时先尝试单独显示播放器，识别失败会提示原因并自动显示对应影片页面。不要猜测播放地址。网站库中的试搜最多扫描 3 部，正式检索按所选上限继续翻页。',
    'online 的验收要核对解码后的封面尺寸和播放帧数。静态图片数据无效时，仅对本次会话已成功读取的同源 GET 列表尝试动态封面。必须按原作品链接配对，避免把相关推荐的海报放入剧照。测试网页播放器时记录实际帧数与进度，勿仅判断加载完成。',
    '扩展中心可安装独立网站适配包。用户自建网站 ZIP 可定义搜索与采集方案。旧版 JSON 和 ZIP 新增网站默认禁用，需到网站库手动启用。适配更新不会新增、删除或启用个人站点。异常页面请用脱敏的结构示例改进通用规则，只有明确要求专站适配时才新增独立站点规则。',
    'selectors 只填 CSS 选择器。card 定位重复条目，link 取详情链接，title 取作品名，image 取封面，next 定位下一页，magnet 缩小磁力提取范围。未定制的项可以留空。不要把导航、推荐流或广告当作品。核对第二页是否新增不同作品，检查详情页与关联页面是否对应同一作品。',
    '网站项可选填 group 字符串，最多 32 字，留空表示未分组。网站库可给网站填写分组，也可先勾选，再输入组名批量移动。选择分组后，「全选」和「取消全选」只改变当前组可见网站的启用状态。清空组名并确认可移回未分组。',
    '「网站库 → 批量导出」导出网站和采集方案。登录 Cookie 独立保存在本机。分享前检查自定义网址、请求参数和规则中有无私人信息。「导入配置」也能读取旧版网站库 JSON。',
    '私人标记由用户在本机选择，共享配置中省略 private。至少测试一个已知作品和一个无结果的关键词。检查列表页的作者、标签和封面，再核对详情与关联页指向同一作品。结构校验通过无法保证网站可用，遇到异常搜索 WARN- 排查。');
  chapter('采集模板 ID · 可组合规则',
    'profiles[].templates 至少选择一个有效 ID。archive 和 peertube 接口不能同时使用，都需要同源的搜索地址。开放索引只接受独立适配文件授权的来源。按每个页面结构组合所需的模板。',
    templates.map(t=>'- '+t.id+' · '+t.group+' · '+t.label+' — '+t.description).join('\n'));
  sceneGuide(chapter,guide);
  skinGuide(chapter,guide);
  chapter('网络收藏 · favorites.json',
    '收藏包保存个人影片库中网络存储的卡片信息。影片文件、本地 HTML 库、缓存图、搜索历史、密码和站点登录会话都不在包中。未设置 ZIP 密码时，链接、片名、分享码等以明文保存。不要分享带隐私信息或临时授权信息的地址，接收者仍需满足原站访问条件。',
    '### 最小示例',
    '可直接用 template favorites 生成 JSON。也可在工程根目录执行下列 Node.js 脚本创建示例包。示例域名只用于校验格式，使用前换为可公开分享的作品页。',
    code(`const {buildPackage}=require('./extensions/extensions.cjs')
const data=${JSON.stringify(sampleConfig('favorites'),null,2)}
const {bytes}=buildPackage(data)
require('node:fs').writeFileSync('collection.zip',bytes,{flag:'wx'})`,'javascript'),
    '### 必填与可选字段',
    list('title 为非空片名，最多保留 512 字。至少提供一种标识，建议用作品页 url。也可用 sources 数组的 url、有效 code 或 magnets 数组的 uri。只有封面、网盘或视频直链不足以识别。',
      '可选 cover 封面地址，images 和 alternateCovers 是网址数组。sources 为含 name、url 的来源数组，tags 和 actors 为文本数组。还可填写 author、series、region、date、year、duration、site、genre、description。',
      'shares 条目可含 provider、url、code，其中 code 是提取码。磁力只保留 BTIH 标识及名称与大小。streams 按播放器支持的条目整理。按 movie-package.cjs 白名单导出，含常见授权参数的链接会被过滤。',
      '同一资源表的多部影片共用详情页时，可设置 directRow 为 true，让网址与片名共同参与匹配。导出后用 unpack 确认有效地址、编号和片名都保留下来。'));
  chapter('备份、迁移与恢复','在设置的常规页导出偏好，另一版本可以手动导入。只迁移通用和播放偏好，登录状态、隐私开关、路径和测速结果留在原设备。片单在批量导出中单独选择。','在「批量导出」中勾选「设置 ZIP 密码」，两次输入相同密码即可导出通用 AES-256 ZIP。解压工具需要支持 ZIP AES，部分工具无法处理中文密码。包名和内部文件名仍可见，密码无法找回。不勾选则导出普通 ZIP。扩展中心会自动识别加密 ZIP，支持传统 ZipCrypto 及旧版 .lgbackup。输入密码后仍会逐项预检。新导入的网站默认禁用，补齐适配时保留已有设置。','扩展中心的已安装列表可检查版本、回退到上次安装的版本或移除扩展。清理下载缓存不会删除已装内容。');

  chapter('API · 本地模块与扩展管理',
    '源码 CommonJS 模块 ./extensions.cjs 支持同步调用。无效配置会抛出 Error。示例只在 Node 中执行。',
    code("const {sampleConfig, validateConfig, buildPackage, readExtension} = require('./extensions/extensions.cjs')\nconst data = validateConfig(sampleConfig('scenes'))\nconst {fileName, bytes} = buildPackage(data)\nrequire('node:fs').writeFileSync(fileName, bytes, {flag:'wx'})\nconsole.log(readExtension(fileName).id)",'javascript'),
    'configFor(type, rows) 创建外层结构，sampleConfig(type) 返回模板，validateConfig(data) 返回校验和规范化后的配置。readConfig(file) 读 JSON，buildPackage(data, name?) 返回 {fileName,bytes}，readExtension(file) 读 ZIP 并返回 {type,name,id,config}。',
    '下面的 window.lumiGarden 是桌面主界面的内部接口。扩展包、浏览器网页和导出的 HTML 不能调用。没有开放 HTTP 服务。除 listen 外方法均返回 Promise，参数为单个值或对象。用 try/catch 处理错误，文件选择取消时应停止后续操作。',
    'init() 返回 sites、templates、settings、scenes、skins、activeSkin、extensions、manual 等。backupSites() 导出可见网站，importSites() 对网站 ZIP 预检或合并旧 JSON。saveSites(sites) 替换整个网站库。',
    'exportPackage({op:"list",type}) 列出当前可导出的条目及其本机 id。传 exportPackage({type,ids}) 导出非空选择，省略 ids 导出全部可见项。传单个 id 可导出单项。skin({op:"apply",id}) 应用已安装皮肤并返回 {skins,activeSkin}。skin({op:"export",id}) 导出对应皮肤。',
    'packages() 选择 ZIP，dropPackages(files) 接收真实拖入的 File 数组。均返回预检 {token,items,errors}，含新版包时另有 assets，按 index 对应每包首项。',
    '确认后调用 reviewPackages({token,choices})。choices 顺序和长度对应预检 items。new 取 add 或 keep，same 和 conflict 取 keep 或 replace。取消用 reviewPackages({token,cancel:true})。完成后读取 results 内各包的 status、count、message，installed 表示有写入，duplicate 表示未写入，error 表示无效。');
  chapter('API · 搜索、页签与导出',
    '先注册一次 listen((key,data)=>{})，按任务 id 路由 result 事件。每次搜索用新 id，保留 favorites 给个人影片库。以下示例仅演示主界面中的调用顺序。',
    code("const api = window.lumiGarden\nconst id = crypto.randomUUID()\napi.listen((key, job) => {\n  if (key === 'result' && job.id === id) console.log(job.items.length, job.final, job.hasMore)\n})\nawait api.search({id, opts:{keyword:'旅行', field:'all', priority:'auto', dedupe:true, limitScope:'site', max:120}})",'javascript'),
    'field 取 all、title、actor、series 或 genre。priority 取 auto、site、recent 或 small。可选 genre、region、site，site 为网站 id，省略时搜索所有已启用站。limitScope 为 site 时各网站独立计数，all 时共享上限。max 为 1 至 500。默认界面每站 120。筛选去重后卡片数可能更少。',
    'result 载荷包含 items、statuses、scanned、final 等。以 final 判断本批结束，保留已返回条目，区分部分异常、正常无结果和全部失败。final 且 hasMore 时可 loadMore(id)。cancel(id) 取消，closeResult(id) 释放任务。pageTags({id,itemId}) 获取作品标签，标签新搜索默认限制来源网站。',
    '「搜作者」先读 item.author，缺失时调用 pageAuthor({id,itemId}) 查询公开作品页。得到作者名后在来源站新开搜索页签，空字符串表示未识别到作者。此操作不受标签的「所有站」开关影响。',
    'board({id,board}) 使用 init().boards 内的榜单 id。restore({id,historyId}) 恢复记录，forget(historyId) 移除记录。export({id,offline,itemIds}) 在完成后导出筛选结果，itemIds 为非空作品 id 列表。offline 为 true 时保存图文资源。监听 export 进度，abortExport() 取消，reveal(path) 仅定位本次生成的文件。');
  chapter('API · 播放、收藏与设置',
    '在播放器右上角点「个人影片库」，右侧会展开片单，默认显示「网络存储」中的收藏。可按标题搜索，点选影片开始播放，用「上一部」「下一部」切换。开启「自动连播」后，当前影片结束时会接着播放下一部。部分站点播放器无法通知软件播放已结束，遇到这种情况请手动切换。',
    '要从本地 HTML 选片，先到「个人影片库 → 打开本地库」导入文件，再到播放器片单的「本地存储」中选择已导入的 HTML。生成片单时只解析所选文件，不读取同目录的其他文件，也不执行页面脚本。遇到不支持的内容，片单会显示说明。要直接播放磁盘上的视频文件，请点播放器的「本地视频」。',
    '收起片单会继续播放。离开播放器页面会停止播放并清空当前队列，保留影片库中的记录。影片库锁定时须先解锁，已隐藏的私人内容不会出现在片单中。',
    'selectFile() 选择本地视频后调用 play({local:true,quality:"720"})。播放链接用 play({uri,quality,start})，pause(true) 暂停，stop() 停止，监听 playback 状态。webPlayer({op:"open",id,itemId,uri,token,rect,original}) 使用结果中已有的站点地址。token 是本次显示的唯一标识，rect 为宿主区域，resize 和 close 沿用 token。能否播放取决于站点授权、格式和片源可用性。',
    'float({id,itemId,itemIds}) 对应「光影播放」。itemId 是点击项，itemIds 是筛选和排序后的作品 ID 列表。缺少直接来源时自动尝试匹配同名作品，卡片没有独立的「找片源」按钮。quickOpen({id,itemIds}) 按当前视区或后续批次传入作品 ID。主进程核对可播放项并处理超限确认。返回的 opened 和 already 是新增及已打开的数量，declined 表示用户取消了超限追加。closeFloats() 关闭全部小窗。browser({op,value}) 支持 go、back、forward、reload、stop、close。',
    'favorite({id,itemId,liked}) 收藏或取消，library() 打开网络收藏。localLibrary({op,id,value}) 支持 list、add、scan、cancel、refresh、open、remove、private。添加和扫描走系统选择器，打开和移除引用记录 id。移除只删索引。桌面导出页和旧版瀑布流由内置浏览器适配，其他 HTML 默认静态预览。只对用户信任的页面启用本地交互，该模式禁止联网。',
    'protection() 查询锁状态，lock() 锁定，unlock(password) 验证，protect({action,oldPassword,newPassword,hours}) 设置保护，action 取 enable、modify 或 disable。请让用户在界面中输入密码。siteLogin({op,url,name,loginUrl}) 支持 status、check、refresh、open、clear。登录依赖站点会话，不要从扩展索取 Cookie。',
    'settings({magnetAction,similarLimit}) 设置磁力操作 thunder、system 或 copy 和相似结果上限 1 至 100。',
    '请在设置中查看和导出本地偏好。',
    '升级请保留原工作目录并单独构建新版本。');
  chapter('API · 光影剧场与截图墙',
    '首次放映后，工具栏只在已创建的搜索结果页和个人影片库的网络存储页显示。没有小窗时，工具栏呈半透明。工具栏默认占一行。宽度不足时，路数、尺寸、暂停和声音移至上方。继续缩窄后，点当前布局或背景效果可循环切换。暂停和声音图标亮起时，分别表示已全暂停或全静音。再次点击可继续播放，或按当前模式的声音设置恢复出声。点「光影剧场」暂停并收起小窗，点右下角的「显示」重新展开。玩法设置只保留通用玩法和当前模式的专属设置。',
    '工具栏可选「暗场」和「原景」。点右侧的特效按钮，可选雾化雨痕、星尘、流绸、极光，也可关闭特效。背景模式与特效分开保存。「暗场」下无法点击或滚动下方页面。点空白处会收起剧场，暂停小窗并静音。若已在弹幕模式放大视频或在星球模式开启投射，第一次点空白处会先返回原布局。选「原景」可直接操作和滚动下方页面。截图墙和音乐点歌台打开时，请先切回其他布局再操作下方页面。背景选择保存在本机，不影响小窗画质或导出内容。从搜索页或结果页打开内置浏览器后，切换到其他页面会停止该网页的播放，浏览器回到主页。',
    '在搜索首页点「随心看」，从已启用的网站中选择一个。顶部显示从首页识别的分类，可横向翻页。点分类会切换片单并播放。优先使用网站可嵌入的播放器，并让视频铺满随心看的播放区域。「画质优先」默认目标为 1080p，「流畅度优先」目标为 480p。实际清晰度取决于片源、网络和网站允许的档位。中间播放当前影片，点两侧卡片或下方封面可切片。主片播完按片单顺序接播。点「精简」只保留播放器和下方的封面队列。没有播放入口、需登录或原站未提供结束事件的页面，可手动切到下一部。',
    'watchSettings({showGuide:true,startCount:5}) 让下次光影播放演示玩法。首次默认开启，startCount 默认 5，范围为 1 至同时播放上限。有空位时优先打开点击项。约 13 秒依次演示自由、平铺、星球、弹幕、专注和截图墙。结束或跳过时仅关闭本次临时添加的其他窗口，专注播放点击项。后续每次点击开一路，允许同一作品多开。可在「设置 → 常规」重新启用，重看前请先关闭上次演示的主窗。',
    '「设置 → 常规」显示同时播放上限，默认 15 路。应用「网速配置」中的测速方案会调整上限，恢复默认后回到 15 路。单独点击影片卡片的「光影播放」受此上限约束。',
    '点「一键弹出」会打开当前滚动区域内可见的影片，跳过重复片源，保留原有小窗。原地再点会按当前筛选和排序继续弹出后面的影片，无需滚动。滚动到新卡片、改变筛选或排序、关闭全部小窗后，会重新从当前视区开始。首次即将超过建议上限时，软件会提醒带宽和 CPU 占用可能增加。点「取消」会停止继续弹出，已经打开的影片会保留。点「继续弹出」可超过建议上限，勾选「下次不再提醒」并确认后，软件会记住选择。',
    '完整展开工具栏时，向右拖动「一键关闭」的垃圾桶到底再松开，可一次关闭所有小窗。中途松开或按 Esc 取消。键盘可聚焦垃圾桶，按住右方向键到底再松开。星球、弹幕和截图墙的运动速度在「玩法设置」的专属设置中调整，三个模式共用，保存后生效。',
    '工具栏左上角按「当前路数 / 建议上限」显示数量。例如 18/15 表示已打开 18 路，建议上限为 15 路。超过上限时，前面的 18 显示为红色。小窗数量没有固定上限，实际同时播放的路数取决于设备、带宽和片源。负载较高时会分批启动，主画面优先。将鼠标停在路数上可查看主画面和排队情况。',
    'watchSettings({quality:"720",pageBatch:3}) 更新剧场偏好并返回合并后的配置。pageBatch 为普通检索每批读取的页数，默认 3，可设为 1 至 10。到达条数上限会保留本页余项。进入本批最后一页时自动续读。单站筛选只推进当前站点，取消筛选会接回其余站点的进度。连续 3 批没有新增可见卡片时暂停自动补读，可再向下滚动或点「继续加载」。limit 由「网速配置」的方案设定，用作普通单开上限和一键弹出的提醒阈值。quality 可取字符串 auto、360、480、720、1080，默认 720。普通小窗以 360p 或 480p 为目标。放大主画面默认最高 720p，可在「设置 → 常规 → 光影剧场 · 放大画质」改为 480p。应用满足高速网络和高性能设备条件的测速方案后，才开放 1080p 自动目标。原站只提供高清档位时保留可播画面。focusQuality 可设为 480、720 或已开放的 1080。screenControl({id,seq,cmd:"quality",value:"480"}) 手动固定单窗档位，传 auto 恢复自适应。网页画质在小窗内切换，可用档位取决于原站和登录状态。',
    'tuneScreens({primary,focused,network,streams}) 上报剧场状态。focused 表示专注和音乐的主画面、悬停放大的小窗、弹幕放大、星球投射或截图墙放大。primary 为小窗 id 或 null，专注模式优先选中放大窗口，其他布局结合可见面积、位置和声音判断。network 为可选下行速率估计值，单位 Mbps。streams 按当前小窗数量接收，每个小窗对应一项，每项为 {id,drop,buffer,waiting}，依次表示小窗 id、掉帧比例、缓冲秒数与是否等待数据。可另传 seq 和当前播放时间 position（秒）用于专注切档。主进程结合 CPU 和内存负载调度。screen 的 info 事件可读取 primary、adaptive、effective、queued 和 queue。',
    '小窗事件 screen 包含 id、event 和 data。小窗 id 与检索任务 id 不同。event 为 web 时使用隔离站点播放器，保留 data.seq 校验当前片源。站点提供嵌入适配时优先使用其嵌入页。网页小窗宽度达到 376 像素时自动收起自制底栏。更小的窗口在视频下方留出独立控制区，宽度不足 156 像素时只保留播放和声音。原页播放优先尝试网页全屏，其次是宽屏。手动退出后，本次播放中不会自动切回。直连和磁力播放保留自制控件。主动点击支持的站内推荐会进入内置浏览器，返回搜索页即可继续观影。showWeb({id,seq,cmd:"mode",value:true}) 切换原站，false 恢复嵌入。cmd 为 retry 时重试。不能在此接口指定外部网址。',
    '自由模式可以逐个拖动小窗。点排序按钮选择铺开方向，默认「右侧」从右边缘往左排，「左侧」从左边缘往右排，每列最多 5 个。「上侧」从上往下排，「下侧」从下往上排，每行最多 6 个。排满才换列或换行。',
    '自由模式选「随机」时，1 至 4 个窗口保持小尺寸，5 个起随机拼贴，尽量铺满可用区域。其他模式只有「随机」按钮，点击直接重排小窗。截图墙会重排左侧视频。切回自由模式会恢复上次选择的方向。',
    '平铺模式按网格排列。弹幕模式下，将鼠标悬停在小窗上可让它停住，点击可居中放大。拖动星球可暂时停止自转，点击视频会让星球移至右侧，在左侧投射放大画面。星球、弹幕和截图墙放大主画面时会立即播放，播完自动重播。手动暂停后可自行继续。专注模式下，点击小画面可切换主片。',
    '「专注」只播放主画面的声音。「星球」「弹幕」「截图墙」点选放大时也只听主画面。点空白处、按 Esc 或点「缩回」，主画面会缩回。点红色 × 则直接关闭这一路视频。星球继续转动，弹幕随机回到滚动队列，截图墙回到浏览状态。收回的影片停止出声，其他窗口也保持安静，直到再次点选或手动开声。全静音和手动设置的单窗静音仍然有效。',
    '在「自由」或「平铺」中，把鼠标停在视频画面上片刻，影片会放大到中央，此时只听这一窗。可将鼠标移到中央操作播放器。移出放大画面、按 Esc 或点「缩回」，画面会缩回原位，声音默认立即切到随机选中的其他窗口。若没有其他可播放的窗口，暂时保持安静。空闲时默认每 10 秒随机换一路声音，切换声音不会跳转视频进度。',
    '点工具栏的调节图标，在「玩法设置」中分别设置自由和平铺模式。只想悬停切换声音时，关闭「悬停放大主画面」。打开「同时播放所有声音」，移开鼠标后会恢复各窗声音。关闭该项并关闭「随机切换声音」，移开后继续听最后选中的窗口。启用随机切换时，「切换间隔」可设为 1 至 600 秒。点「保存」后生效。',
    '### 音乐 · 唱片点歌台',
    '先打开几部影片，再点剧场工具栏的「音乐」。点歌台左侧按已打开的小窗列出唱片和片名。封面取自视频截图，暂时无法取帧时保留唱片图案。输入片名可筛选列表，用滚轮或「上一页」「下一页」翻页。点唱片即可在右侧播放，其他影片取到画面后会暂停。',
    '主画面下方可重唱、切换上一首或下一首、播放或暂停、一键静音。再点扬声器可恢复声音。有多首时，点「随机」立即换到另一首，再点一次恢复顺序播放。默认播完自动切歌，可在「玩法设置 → 音乐 · 专属设置」关闭。部分网页无法报告播放结束，可手动切歌。',
    '视频下方的绿色阶梯频谱跟随声音变化，暂停或静音时停止。可选「流行」「摇滚」「爵士」风格，或试用「机器人」「老电话」「回声」音效。一次使用一种，点「原声」或再次点击当前效果即可还原。若播放器限制读取音频，会保留原声并提示频谱和调音暂不可用。',
    '左侧视频持续播放，第一张截图飞出时右侧数字雨瀑布流开始滚动。先快速铺满一屏，再按设定的随机间隔取帧，逐张替换最早的截图。watchSettings({wallMinSeconds:5,wallMaxSeconds:15,wallRandom:false,wallLimit:100}) 设置铺满后的随机间隔上下限、是否跳至随机时间取帧和一屏的最大保留张数。鼠标悬停只暂停当前列。点截图在墙内放大，从记录的时间继续播放。截图只存于内存，达到限额淘汰旧图，离开时释放。',
    '网页小窗用 captureFrame({id,seq}) 截当前帧，启用随机跳转后才用 captureFrame({id,seq,randomize:true}) 在可定位区间跳转并等待新画面。成功返回 {url,seconds,seekable}，url 为静态 JPEG 数据。不可定位的直播按当前进度截取。优先绘制可读取的视频帧，只有无遮挡时才可回退裁切网页播放器。登录、受保护媒体或未就绪时可能返回 null。每路最多一个请求，播放序号变化时丢弃旧结果，离开时调用 screenControl({id,seq,cmd:"cancelFrames"})。网页回跳能力由站点决定。');
  chapter('回信公馆 · 遗物',
    '雨夜里，十三封信在六间旧室等你。第一圈不扣次数，后续有二十次循环。调查没有体力条或总时限。按 J 读信，H 查看线索，P 暂停。',
    '原版与「遗物」在本机分别保存进度。进入场景可用 M 选片，靠近老电视或画框后注视影片。影片播放时，回廊里的时间仍在流逝。');
  chapter('沉浸式观影 · 直接进入',
    '选好场景，点「进入场景」。有一部影片就可以放映，不用填满每个屏幕。普通场景会优先安排主屏，互动场景的空位使用试映短片。',
    '当前片单没有可播放的影片时，首次进入会提示你。点「直接进入」即可探索，或点「返回选片」换一份片单。成功进入后，本机当前用户不再收到这条提醒。',
    '没有影片时不会启动定时换组。普通场景可以返回选场页添加影片，回信公馆等互动场景也可以在场景内选片。',
    '在《回信公馆》v1.2 中，走到电视或相框正面，再单击屏幕或按 T 注视。开门和调查也需要先走近目标。按 H 可以查看下一步线索。'),
  chapter('API · 沉浸式观影与片单',
    '场景按需排成两行，支持左右滑动和翻页。下方三张来源卡依次是光影剧场、搜索页和个人影片库。默认使用最近访问的可见搜索页，点页名右侧的箭头即可切页。选中来源后自动加入可播放影片。入场后默认收起工具栏。支持转头的场景可直接环顾，走动需在右上角遥控器中开启，座舱等固定机位不能走动。',
    '点击屏幕进入专注观看，可对当前影片暂停、播放、调整音量或静音，已知时长且可定位时可拖动进度。直播、网页未报告时长或限制控制时部分按钮不可用。提示「请用站点控制」时点「站点控制」使用原站控件。按 Esc 退出专注。影片音量和环境音量相互独立。',
    'watchSettings({roomGuide:true,roomFullscreen:true}) 设置沉浸式观影首次预演和进入时全屏，两项默认开启。首次进入模块时无需启动片单即可预演雨巷橱窗。完成或主动跳过后保存 roomGuide:false。选景页也可调整全屏。roomFullscreen(true) 请求原生全屏，退出时传 false，仅恢复本次接管的窗口。',
    '环境音按 model 选择，在本地合成。通过 watchSettings 的 roomVolume 调节音量，范围 0 至 100，默认 40。0 同时关闭环境音与广播，不影响影片声音。场景扩展不需要携带音频或脚本。',
    '加载时镜面隧道使用场景模型的本地预览图。首帧就绪后从中央放大，三维场景的 playIntro() 返回 Promise，完成后停在配置的观影位。skipIntro() 跳至终点，destroy() 释放场景。以上为渲染器内部方法，扩展只需按 scenes.json 选择模型与机位。无三维组件或 WebGL 2 时使用固定背景。预演时 Esc 返回选景，正式入场时 Esc 跳过动画。',
    'companion({action:"list",id,itemIds}) 按当前筛选顺序返回 {id,title,web} 数组，web 为 true 时由隔离的站点播放器放映。选择光影剧场时传 id:"theater" 和空数组，返回的 id 对应小窗，入场时仍使用同一组小窗标识。网页模式用 showWeb({room:true,id,seq,cmd:"retry"}) 重试，切换嵌入或原站使用同一 room 标记和 mode 命令。网页未报告结束时可定时或手动换组。start 传同一 id、完整有序 itemIds、capacity 和 mode。capacity 受场景屏数与同时播放上限限制。sequence 为顺序接映，每屏结束时独立接播下一部。loop 固定循环当前影片。timed 定时换场，每组循环至倒计时结束。',
    '计时器由观影页面管理，默认 5 分钟，范围 1 至 180 分钟。sequence 和 loop 也可勾选定时换组。暂停保留剩余时间，手动或到时切换使用 companion({action:"advance"}) 并重新计时。返回选景或切换模块调用 companion({action:"stop"})。');
  chapter('私人内容与异常报告',
    'init().privacyHidden 是上次的全局隐藏状态。privacy(true) 对应右侧眼睛图标的隐藏操作，privacy(false) 恢复显示。网站库用 site.private === true，保存时保留完整数组。localLibrary({op:"private",id,value:true}) 标记本地文件，false 取消，返回最新可见列表。标记按登记路径保留，刷新和重扫不会取消。',
    '合并影片有任一私人来源时整张卡片标为私人。隐藏时不搜索私人站点，导出排除隐藏内容。这个开关只控制可见性和操作范围，不提供密码验证或加密，也不改写已经导出的副本。不要用它替代收藏保护。',
    'contentTypes 是按内容证据生成的标签数组。正文区至少 500 个可见字符可判为小说。漫画阅读区至少 3 张有效图，或无播放器的正文内至少 5 张达到 100 KiB 或 400×500 的大图，可判为漫画。明确播放器、视频流等证据判为视频。标签可并存，无法确认时留空。真实播放页的样图优先，卡片取中段。多磁链只展开最大一条，在光影播放中选源。自由模式可拖动边缘或四角调整小窗尺寸。',
    '搜索页头直接显示所有网站的进度。异常网站排在前面，登录、验证等提示显示在对应网站卡片上，点击「需要用户操作」即可处理。页头滚出后，筛选栏会显示已有结果的网站。点击站名格子只看该站，再点一次恢复。可用滚轮、触控板或左右箭头切页。原站明确关闭检索时，自动识别方案只会在公开首页按标题匹配。普通站内检索没有取得可用资源时，含首次最多尝试 3 次。登录、验证、限流或拒绝访问等情形请按提示处理。封面底部只展示已加载的子图，全部失败时最多尝试 3 轮后收起。',
    '在网速配置中手动输入下载和上传速率，然后设定带宽和 CPU 目标，使用本机负载估算四个可选方案。',
    'network({op:"measure",bandwidth:60,cpu:50}) 使用 10 至 100 的整数百分比，返回 stats、plans 和本次检测的 token。network({op:"cancel"}) 停止检测。network({op:"apply",token,index:0}) 只接受最近检测的候选序号，network({op:"reset"}) 恢复默认。watch.network 中 downloadKbps、uploadKbps 为千比特每秒，pageInterval 为同一方案两次列表读取的最小间隔秒数，workers 是并发上限。',
    '卡片叹号按来源显示数量，已确认的网页播放器不需要同时提供磁链或直链。WARN-NO-RESOURCE 表示详情补齐后仍未识别到可用资源。普通公告和广告遮罩有明确关闭入口时会自动处理。遇到纯 18 岁二选一时，可在站点卡点「本人确认」。确认后重试该站，仅本次运行内对同一 HTTPS 来源复用。开启隐私隐藏、清除本站登录或退出可撤销，原站可能自行记住选择。HTTP 403、登录、附带协议、验证码或身份验证仍在原站处理。',
    '按 statuses[].warnings 中的 code、stage、detail、url、advice 排查。WARN-LOGIN、WARN-VERIFY、WARN-RATE 分别检查登录、站点验证和限流。WARN-CLOSED 表示站内检索已关闭，WARN-ACTION 表示需要在原站完成选择。本地日志保留具体错误码。WARN-ENTRY、WARN-PAGE、WARN-DETAIL、WARN-RELATED 分别检查入口、翻页、详情和关联资源页。WARN-EMPTY 需对照站内同词搜索判断是否真的无结果。「前往验证」在内置浏览器打开原站，由用户自行完成验证。「验证后重试」使用原关键词重搜该站。「本地报告」可复制摘要或下载 TXT。完整日志可能含搜索词和站点，分享前请核对。');
  return chapters;
}
function sceneGuide(chapter,guide){
  guide('scenes','沉浸式观影 · scenes.json',
    '先让作者确认构图和屏幕布局，再建模和制作互动。交付前从多个移动视角检查画面、屏幕可用性和运行流畅度。',
    '### 先确认画面，再做模型',
    '先给出构图、起始视角与屏幕布局，标注遮挡、数量和素材来源。作者确认后再做模型与交互。可选 AI 自行建模，或在创作者授权且已绑定账号后选 Tripo 建模。素材上传、扣费须另行确认。角色完成骨骼绑定后可选 Mixamo 动作。交付前检查转头、移动范围、性能和每块屏幕的可用性。',
    '### 直接创作独立空间',
    '运行 LumiGarden.exe --lg template studio config.json 可得到完整的单屏放映间。用自己的 AI 或文本编辑器修改后按「共创」章节打包，不依赖 Skill。布局字段规则见下一节。只改已有模型的气氛时，可用下面的预设示例。',
    '### 雨巷预设示例',
    '目标是保留「雨巷橱窗」的街巷和六台电视，让雨丝更细、天光略偏蓝、屏幕稍亮。以下示例沿用官方 assets/scenes.json 的调色思路，换用独立 id。它可作为本地扩展直接打包。',
    example('scenes',{id:'studio-drizzle',name:'杂货铺 · 薄雨',model:'rain',screens:6,light:'#c9e4ff',brightness:1.08,
      weather:'rain',weatherIntensity:.65,camera:'front',fov:44,screenBrightness:1.06,overlay:true}),
    '### 从配置到观影',
    list('复制示例保存为 drizzle.json。只复制 JSON 对象，不含章节文字或代码围栏。更改内容前先换成自己的 id 和 name。',
      '按「共创」生成并填写 meta.json，执行 LumiGarden.exe --lg asset drizzle.json meta.json drizzle.zip，再执行 LumiGarden.exe --lg verify drizzle.zip report.json。',
      '将 drizzle.zip 拖入「扩展中心」上方的导入区。核对条目后确认导入。在「沉浸式观影」选择新主题，选一部影片，确认主画面位于正向电视中。再选六部检查所有屏位。',
      '也可以点「批量导出」，勾选一个官方场景并导出所选，用 unpack 读取参数。修改副本的 id 与 name 后再打包，保留原版作为对照。'),
    '### 交付边界',
    '场景 ZIP 可以保存机位、亮度、气氛、屏数及内嵌的预览图和贴图。内置模板的几何、互动和环境音随模型提供。studio 支持自定义静态几何和屏幕。ZIP 中不增加独立图片、视频、脚本或模型文件。分发方式见「在线资源」，无源码制作参阅「创作 Skill」，引擎开发见「原创三维」。');
  chapter('独立空间 · studio 结构与素材',
    '按「共创」生成 studio 模板。结构使用 model 为 studio 的场景条目，顶层 screens 可省略，指定时应与 studio.screens 数量一致。固定观影位可环顾和专注。新脚本和自由行走逻辑需开发版接入，勿在扩展内放入脚本或外链。',
    list('studio.eye 与 target 分别为眼位和注视点。使用右手坐标 [x,y,z]，单位米，Y 向上，默认朝负 Z。坐标范围 −20 到 20，水平视线长至少 0.1 米。background 填 #RRGGBB。',
      'studio.screens 数组放 1 至 6 块 16∶9 屏幕，每项含中心点 at、宽 width（0.1 至 16 米）和绕 Y 轴角度 yaw（默认 0 度，朝正 Z，正角转向正 X）。第一块必须朝向观众并位于前方。',
      'studio.objects 放 1 至 200 件物体，每项设置 shape、at 与 size，可选 rotation 及 color。size 各轴 0.001 至 40，rotation 为 XYZ 欧拉角，每轴 −360 至 360 度。box、sphere、cylinder 按完整尺寸，圆柱沿 Y 轴。mesh 型物体须带从 0 开始的 mesh 索引，size 改为缩放比例。',
      'studio.meshes 可放最多 32 份网格。positions 为 Float32LE XYZ，最长边归一为 1，中心归零。indices 为 UInt16LE 三角形索引，colors 为 sRGB RGB8，均使用标准 Base64。可选 motion 含 fps（1 至 30）与 frames（2 至 120 个与 positions 同长的姿态帧）。每份网格都要被引用。',
      '网格合计最多 3 万顶点和 3 万三角面。所有实例合计最多 3 万面，动画网格合计最多 1.2 万顶点，帧解码合计最多 8 MiB。模型转换工具可选，不把原始 GLB 装入 ZIP。'),
    '验证时先测单片，再测全部屏幕。确认环顾和专注时无遮挡、黑屏或明显掉帧。能移动的场景另查移动边界与碰撞，固定机位写清不支持行走。记录机器、帧率或帧时间及未验证项。');
  chapter('创作 Skill · 用 AI 制作独立观影空间',
    '选用 Skill 时，需要能读文件和执行 Node.js 22.15 或更高版本的 AI 工具。也可直接按上一节制作。观看需 LumiGarden 2.0.0-beta.52 或更高版本及三维组件。',
    list('可由本人或 AI 根据本章场景制作规范创作，先确认构图与屏幕位置，再制作模型与交互。',
      '告诉 AI 想要的氛围、观影位和屏幕数量。示例请求为「做一间深海观影舱，两侧舷窗，一块主屏。AI 自行建模，先给我看构图」。',
      '可改选 Tripo。先在 AI 工具中连接授权，再确认上传素材、模型与费用。商城提供的 Skill 免费，Tripo 可能扣除账号积分。',
      '角色可在绑定后选配 Adobe Mixamo 双足人形动作，也可以使用自有动作。在 Blender 中选中已设置动作的网格，用脚本烘焙。具体操作和账号限制见 references/mixamo.md。',
      'AI 在技能目录运行 node scripts/build.cjs assets/observatory.json config.json 生成草稿，按「共创」章节调用打包 Skill 生成 my-room.zip。回到「扩展中心」上方点「导入扩展」，选择生成的 my-room.zip，核对名称和同名冲突后确认导入。',
      '进入沉浸式观影选中新场景，先用一部影片检查主屏，再试多路、环顾、专注和退出。缺少三维组件时先补装。'),
    '原创空间使用 model 为 studio，studio 字段提供眼位、目标、背景、屏幕和静态几何。以米为单位，Y 轴向上。最多 6 屏、200 件物体，导入网格合计最多 3 万顶点和 3 万三角面。具体字段见技能包 references/format.md。禁止在扩展包夹带脚本、外链或 GLB 文件。'),
  chapter('场景字段 · 范围与默认值',
    '每个 scenes 数组成员只使用以下字段。必填 id、name、model。原创空间还要提供 studio 字段，屏数与布局一致。其余字段省略时自动取默认值。通用编号规则见「ZIP」。字符串和布尔值要分开，数值不要带单位或引号。',
    '### 内置模型与可用屏数',
    list(...sceneDefaults.map(s=>s.model+' · '+s.name+' · 最多 '+s.screens+' 路 · fov '+s.fov+'° · weather '+s.weather),
      'studio 原创空间 1 至 6 路，默认 fov 50°。旧版兼容 snow 6 路、monitor 12 路、office 4 路，默认 fov 38°。新包避免使用旧编号 reunion。'),
    '### 画面布局',
    list('model 选上方模型。新预设要换 id，保留 model。例如 model 为 rain，id 可用 studio-drizzle。',
      'screens 是可用槽位数，从 1 到模型上限的整数，默认取上限。降低该值会截去尾部槽位。保留完整布景时，可先筛选搜索结果以减少片单数量。',
      'camera 选 front 正面、left 左侧、right 右侧或 overview 全景，默认 front。座位模型的侧面只改变朝向，全景仍坐在原位。',
      'fov 是基准垂直视场角，28 至 62 度，越小越近。窄窗口会自动调整取景。先用默认值确认前排屏幕完整，再微调。'),
    '### 灯光与天气',
    list('light 是 #RRGGBB 色值，默认 #ffffff。brightness 调节场景光照，范围 0.4 至 1.8，默认 1。雾、灯光与受光材质变化明显，自发光部分可能不变。',
      'screenBrightness 调节原生视频屏亮度，范围 0.4 至 1.5，默认 1。网页播放器的最终亮度还受网页渲染方式影响。',
      'weather 可取 none、rain、snow。weatherIntensity 取 0 至 2，默认 1，0 关闭降水。雨巷有专用雨幕，驾驶舱在窗外降水。列车与电视塔的三维版不绘制通用降水，建议保留 none。',
      'overlay 是 true 或 false，默认 true。它控制模型支持的显示层，例如显像管表面细节和驾驶舱数据层。它不控制遥控器。'),
    '### 图片字段',
    list('preview 可选，供选景和隧道动画使用。建议与模型观影位一致的横版构图。未提供时优先沿用 texture，再使用模型默认图。',
      'texture 可选，按模型选择 1672 × 941 的静态 PNG（rain、cockpit）或同尺寸 JPEG（train、tower）。旧兼容模型不支持自定义贴图。按官方图中的透视、设备和屏幕开孔制作。改变图像不会移动视频位置。',
      '两项都直接放在单个场景对象内，使用完整图片 Data URL，单图最多 8 MiB。编码及预览图尺寸上限参阅「皮肤素材」。导出时会带上该预设已关联的可选图片，省略两项的预设沿用模型自带美术。'),
    '片单、播放上限、换组计时、环境音量、实时播放进度、视角和移动权限由用户控制，均不属于场景配置。');
  chapter('场景案例 · 把贴图和预览装入 ZIP',
    '将代码保存为工程根目录的 pack-drizzle.cjs。运行 node pack-drizzle.cjs 生成带官方雨巷参考图的独立示例。检查屏幕对齐后，把两个输入路径分别换为自己的预览图和静态贴图。再次运行时请改输出名。',
    code(`const fs = require('node:fs')
const {imageData} = require('./extensions/skin-config.cjs')
const {buildPackage,configFor} = require('./extensions/extensions.cjs')
const image = file => imageData(fs.readFileSync(file))
const scene = {
  id:'studio-drizzle-art', name:'杂货铺 · 雨后', model:'rain',
  preview:image('ui/preview-rain.jpg'),
  texture:image('ui/scene-rain.png'),
  weatherIntensity:0.25, light:'#cae6ff'
}
const {bytes} = buildPackage(configFor('scenes',[scene]))
fs.writeFileSync('drizzle-art.zip',bytes,{flag:'wx'})`,'javascript'),
    '用 node src/main/cli.cjs verify drizzle-art.zip 确认 type 为 scenes，count 为 1。导入后先验收预览与三维贴图，再批量导出和解包，确认图片字段完整。');
  chapter('官方场景 · 四个设计案例',
    '以下槽位从 0 开始。场景可用槽位、同时播放上限和片单长度共同限制播放路数。未填满时优先给正向屏安排有声影片，部分空闲位置随机分配。',
    '### 雨巷橱窗 · 先保证看清正面主屏',
    'ui/rain.js 组合街巷、店面和雨幕。ui/rain-crt.js 把视频映射到凸面玻璃内侧。槽位 4 和 1 对应两台大电视。做双片版本时保留 screens 为 6，勾选两部即可。写成 2 时仅保留槽位 0 和 1，会失去左侧大电视。点灯具与雨链检查互动，开启走动后沿橱窗两边检查屏幕边缘和环境阻挡。',
    '### 重装行进 · 固定驾驶位',
    'ui/cockpit-display.js 负责屏幕与机壳，ui/cockpit-city.js 负责舱外景物。0、1 为正面主屏，2、3 在左侧，4、5 在右侧。机位只允许水平左右各转 105°。换气氛优先调 light 和舱外天气，保留 fov 62。检查开场和跳过开场后，双手与操纵杆均不应挡住主屏。',
    '### 晴海列车 · 三面观景窗与四路影片',
    'ui/train.js 将三个屏幕嵌入后窗上方，槽位 0 是中央大屏，1、2 是左右小屏，3 是平板。座位允许水平左右各约 83°、上下各约 20°。ui/train-service.js 统一控制减速、停靠、发车和到站广播。让列车经过右侧白帆岛、左侧海樱岛，检查停车时站台不漂移，环境音关闭后不打断影片原声。',
    '### 落日禁区 · 多台电视共享片源',
    'ui/tower-sets.js 的 receivers() 定义 17 台电视的空间位置与 11 个频道。主屏使用 0、10，未分配 10 时三维主屏可共用 0。要播满 11 路，场景 screens 与同时播放上限都要足够。开启绕塔观察各方向，确认同频道的网页播放器跟随朝向镜头的电视，警戒带不遮挡正向屏。');
  chapter('原创三维 · 从源码接入新模型',
    '仅供持有项目源码的开发者。目标是把新几何、镜头、灯光和交互接入现有播放器。普通扩展作者可跳到「场景验收」。下节给出最小场景工厂，以下步骤完成宿主接线。',
    '### 1. 从观影位反推尺寸',
    '先画出正面主屏、次屏及前景遮挡物，固定一个 16∶9 观影位。沿 Three.js 的 Y 轴向上，约定坐标单位为米。示例眼高 1.4，离正面屏幕约 3.8，朝向负 Z。让 1 至 2 块主屏几乎正对镜头，主屏优先占用槽位 0。把天花板、控制台与装饰安排在画面边缘。',
    '### 2. 注册模型与回退画面',
    list('scene-config.cjs 的 models 增加 studio，包括中文名、最大屏数、天气和 fov，若要默认显示则加入 defaults。示例取 1 路、none、44。',
      'ui/scene.js 引入工厂并加入 createScene 的分派表。ui/companion.js 在 models 集合注册，并为 roomScreenSlots 设置主屏优先序列。',
      '准备 ui/preview-studio.jpg，按 1672 × 941 像素的正面机位制作。参考 flatScene 中的 train，记录每个玻璃内沿的左、上、右、下坐标，按槽位顺序接入固定机位。核对 preview 图片与实际回退背景名。若采用定标贴图，再补齐 plated、atlas、贴图格式和 asset-library.cjs。',
      'ui/scene-intro.js 的 shots.studio 可从 [3000,[0,0,1.4,3.8,0,1.65,0]] 起步。第一项为时长毫秒，其余关键帧依次为进度、相机 xyz 和注视点 xyz。终点自动接当前预设，测试跳过与减少动态效果。',
      'ui/ambience.js 补充事件间隔和声源，控制总增益，处理暂停与退出。避免把环境音写入影片声轨。'),
    '### 3. 处理播放、交互和释放',
    '每块显示面调用宿主的 screen(parent,index,width,height,x,y,z)。index 对应逻辑频道，不是播放器窗口 id。为每个可点物件调用 action(mesh,label,handler)，返回提示文本。用 tick(elapsed,camera) 驱动环境变化。调用 batch 前将动态部件与静态网格分开，停用时释放自建的监听器、渲染目标、计时器和声音，宿主负责场景树内的网格与材质。',
    '### 4. 把资源纳入实际安装流程',
    '核对 pack.cjs、installer/Build.ps1 的 art 分组、hot.cjs 的 artCode 和 ui 文件名单。固定画面需要的预览图放在基础组件。新模型的模块、大贴图随三维组件提供。同步调整 test/scene-config.test.cjs、test/scene-ui.cjs 中的内置列表和断言。分别检查仅装基础组件、完整安装与升级后首次启动。');
  chapter('三维工厂 · 单屏放映间',
    '源码示例，保存为 ui/studio.js。先按上节接入 studio。模型只有一个固定座位、一个屏幕和一个切换灯光的按钮。屏面朝正 Z，略微置于框架后方。四边用独立几何围合，让人从斜角也能看到面板厚度。',
    code(`export function studio({T,scene,group,box,screen,action}) {
  const room = group(scene)
  const lamp = new T.PointLight(0xffba74, 6, 5)
  lamp.position.set(1.5, 2.2, 1)
  room.add(lamp, new T.HemisphereLight(0xc6daff, 0x423231, 1.4))
  box(room, 0x222739, 8, 4, .15, 0, 1.7, -.3)
  box(room, 0x30221d, 8, .1, 6, 0, -.05, 2.5)
  const frame = group(room, 0, 1.4, 0)
  for (const side of [-1,1]) {
    box(frame, 0x15161c, 3.36, .10, .15, 0, side * .94, 0)
    box(frame, 0x15161c, .10, 1.78, .15, side * 1.63, 0, 0)
  }
  screen(frame, 0, 3.2, 1.8, 0, 0, -.03)
  const button = box(room, 0xff9a53, .16, .16, .1, 1.9, 1.35, 0)
  action(button, '切换壁灯', () => {
    lamp.visible = !lamp.visible
    return lamp.visible ? '壁灯已开' : '壁灯已关'
  })
  const eye = [0,1.4,3.8], target = [0,1.4,0]
  return {eye,target,farEye:eye,farTarget:target,
    aspect:16/9,seat:{yaw:1.1,pitch:.32}}
}`,'javascript'),
    'seat.yaw 和 seat.pitch 为弧度上限。步行模型可使用 walk 数组 [xMin,xMax,zMin,zMax] 并实现 constrain(position,previous)，把活动边界对应到栏杆、墙或家具。环绕模型参考 ui/tower.js 的 orbit。一个空间只选择一种相机移动方式。');
  chapter('场景验收 · 画面与故障排查',
    '### 选景与播放',
    list('从最后查看的搜索页签进入，再切到个人影片库。核对筛选与锁定状态，不把上一次片单写入扩展。',
      '分别选择 1 部、2 部、满屏及超出容量的片单。检查声音切换、未分配屏幕、顺序接映、固定循环、定时换场及手动下一组。',
      '分别用本机视频和站点网页播放器试播。对照 16∶9、竖屏与带字幕的影片。站点要求交互时用遥控器中的「操作网页」。'),
    '### 摄影机与性能',
    list('进场应先交代环境，再停在观影位。跳过开场和完整播放的落点要一致。支持环顾时无需先开启走动，位移需用户在右上角遥控器主动开启。',
      '检查 16∶9、窄窗口和全屏。分别在正面和极限角度观察四角漏光、穿模、画面变形及网页层错位。检查复位、暂停、换场、返回选景、反复进出时声音或视频是否残留。',
      '在无三维组件或 WebGL 2 不可用时验证固定机位。此时保留观影，无法转头或移动。若仅有固定图，先核对三维组件安装情况与 WebGL 2。'),
    '### 常见报错',
    list('「存在不支持的字段」 → 自定义脚本和文件路径均不支持。带 preview 或 texture 的场景使用 extensions.cjs 的 validateConfig 校验。scene-config.cjs 的 validateScenes 仅检查拆去图片后的模型参数。',
      '「model 须使用支持的内置场景标识」 → 填模型英文编号，不填场景中文名称、文件名或自定义 id。',
      '有设备没画面 → 核对片单数量、screens、同时播放上限及槽位优先级。先用单部已确认可播放的影片排除来源问题。',
      '亮度变化不明显 → 区分场景受光材质与视频增益，逐项调节 brightness、screenBrightness。'));
}

function skinGuide(chapter,guide){
  guide('skins','换肤 · skins.json',
    '仅调整底图、配色、边框和视觉动效，不改布局和功能。交付前用宽窄两种窗口检查文字对比度、按钮可读性与点击区域。',
    '### 从一套能直接安装的配色开始',
    '这份「暮光」使用深色底、暖色按钮和两种不同宽度的边框，不依赖外部图片。先验证颜色和可读性，再按下一节加入图片。CLI 的 template skins 会另外生成一套带内嵌纹理的「琥珀暮色」示例。',
    example('skins',{id:'studio-twilight',name:'暮光',accent:'#f9be7a',base:'#171826',shade:.6,
      cardBorder:{color:'#edac84',width:2},windowBorder:{color:'#adbaff',width:3}}),
    '复制示例为 twilight.json，先改 id 和 name。按「共创」用内置 asset 命令将 twilight.json 和 meta.json 打包，再执行 verify。将 ZIP 拖入「扩展中心」上方的导入区并确认导入。点「网站库」右侧的「换肤」，点皮肤卡片即可实时预览。用预览窗上方的页签查看各页面效果。点「应用皮肤」保存选择。未应用就切换到其他页面，会取消预览并恢复上次保存的皮肤。',
    '### 可用字段',
    list('必填 id 和 name，遵循「ZIP」一节的规则。避开 default、aurora 和已有皮肤编号。',
      'base 为底色，默认 #101214。accent 为按钮和强调色，默认 #55d9bc。用六位十六进制 #RRGGBB，不填透明度、颜色名称或 CSS 函数。',
      'shade 是底图上的暗色遮罩浓度，0 至 1 的数字，默认 0.65。0 完整显示图片，1 遮住图片。',
      'backgrounds 是可选对象，按页面键设置底图。每个值为内嵌图像字符串，省略或空字符串表示该页不使用图片。',
      'cardBorder 控制瀑布流卡片，windowBorder 控制光影播放小窗。可选字段只有 width、color、image。width 为 0 至 14 的整数像素，默认 0 表示沿用原样。color 默认分别为 #30373e、#55d9bc，image 留空时只显示颜色。'),
    '### 页面键一览',
    list('home 搜索首页，result 搜索结果，favorites 个人影片库的网络存储，localLibrary 本地存储。',
      'browser 浏览器起始页，sites 网站库，extensions 扩展中心背景，companion 沉浸式观影选景页。',
      'settings 设置，player 播放器外层。皮肤不会替换站点网页、三维模型或影片内容。'));
  chapter('皮肤素材 · 图片与动态边框',
    '### 嵌入图片',
    'backgrounds.home、cardBorder.image 和 windowBorder.image 等字段直接填写 Data URL 字符串。固定前缀由实际文件格式决定，后面连接原始图片字节的标准 Base64 编码。不换行，不加路径。可以用下一节的脚本自动生成。',
    list('PNG 或 APNG → data:image/png;base64,',
      'JPG 或 JPEG → data:image/jpeg;base64,',
      'GIF → data:image/gif;base64,',
      'WebP → data:image/webp;base64,'),
    '单图文件不超过 8 MiB，宽与高各 1 至 4096 像素。动图最多 240 帧，画布宽 × 高 × 帧数不超过 128000000。例如 1920 × 1080 可用 61 帧，62 帧超限。不要使用 SVG、视频、文件路径、网络地址或 CSS。每次复用图片会重复写入 Base64，制作时还要核对整包上限。',
    '### 针对看板娘和边框构图',
    list('底图按中心裁切并铺满页面。建议以 16∶9 起稿，同时预览窄窗口。把人物与灯光放在搜索框两侧，避免眼睛和标题重叠。让四边留出裁切余量。',
      '卡片和小窗仅显示图片外沿的环形区域，中心透明。避免把主要装饰画在中心。用可平铺感的光带或渐变，分别检查纵向卡片、横向小窗和圆角。',
      '先以 2 至 4 像素宽的静态边框确认层次，再做短循环。边框会同时绘制在多张卡片上，优先降低动画分辨率和帧数。',
      '看板娘随页面切换可用 backgrounds。要做拖动、点击对白和收起，见「在线资源」的 pets。皮肤 ZIP 不包含脚本。'));
  chapter('皮肤案例 · 自动写入看板娘',
    '源码示例。准备有使用权的 portrait.webp 和 edge.png，前者为已完成构图的首页图，后者为可平滑裁切的边框纹理。把脚本存为项目根目录下的 make-skin.cjs。运行 node make-skin.cjs 创建 portrait.json。imageData 会检测图片格式、尺寸和帧数。',
    code(`const fs = require('node:fs')
const {imageData} = require('./extensions/skin-config.cjs')
const {configFor,validateConfig} = require('./extensions/extensions.cjs')
const embed = file => imageData(fs.readFileSync(file))
const skin = {
  id:'studio-rainlight', name:'雨幕放映',
  base:'#101923', accent:'#85ecde', shade:0.48,
  backgrounds:{home:embed('portrait.webp')},
  cardBorder:{width:2,color:'#468884'},
  windowBorder:{width:3,color:'#aadfe2',image:embed('edge.png')}
}
const config = validateConfig(configFor('skins',[skin]))
fs.writeFileSync('portrait.json', JSON.stringify(config), {flag:'wx'})`,'javascript'),
    '### 打包与修改',
    '在同一目录运行 node src/main/cli.cjs pack portrait.json portrait.zip，完成后运行 node src/main/cli.cjs verify portrait.zip。要改为动态图，只需把对应文件名改成真实的 APNG、GIF 或动画 WebP 文件名。脚本按实际字节识别格式。再次运行时请指定新的输出文件名。',
    '### 官方案例的实现位置',
    'skin-config.cjs 内「极光之夜」使用小尺寸程序纹理作为首页图和小窗边框。assets/skins.json 的「夜潮」只改颜色与宽度。ui/skins.js 负责按页选择图片，ui/skins.css 使用居中覆盖和遮罩绘制边框。可在「换肤 → 批量导出」中勾选喜欢的皮肤，unpack 后换 id 再修改。');
  chapter('皮肤验收 · 预览与排错',
    '### 从预览检查到真实播放',
    list('先在「换肤」中预览 home、result、favorites 和 localLibrary，确认四个页面的图片分配正确。切换到其他页面，确认未应用的预览已取消。重新选择该皮肤并点「应用皮肤」，再打开设置核对正文、输入框、禁用按钮和错误信息的可读性。',
      '在真实搜索结果滚动多屏，检查卡片圆角、星标、标签和诊断按钮。进入光影播放，检查小窗缩放、拖动、切换布局与字幕，确认图片只沿边缘展示。',
      '应用后重启，确认保留选择。导出该皮肤并使用 verify 与 unpack，核对十个背景键、两套边框和图片前缀。'),
    '### 按问题定位',
    list('「图片类型或 Base64 编码不符」 → 检查文件实际格式、空白符、换行、填充符和 MIME 前缀。优先使用 imageData 重新编码。',
      '「存在不支持的皮肤字段」 → 检查 backgrounds 的键名大小写，边框对象只保留 width、color、image。不要添加 author、url、css 等皮肤字段。',
      '预览图太暗或不显示 → 检查选择的页面键、shade、图片透明度和中心裁切范围。',
      '边框不显示 → width 先取 3，image 留空，color 临时设为醒目纯色。若纯色可见，再检查纹理外圈是否透明。',
      '滚动掉帧或配置过大 → 先把卡片动图换成静态色，再减小小窗纹理和背景帧数。检查是否把同一张图重复写到多个页面。'));
}

module.exports={manualSections,studioTemplate};
