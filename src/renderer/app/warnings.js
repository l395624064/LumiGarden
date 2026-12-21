'use strict';

window.showWarnings = (() => {
  const dialog = node('dialog');
  dialog.id = 'warningDialog';
  dialog.setAttribute('aria-labelledby', 'warningTitle');
  dialog.onclose = () => {
    if (!dialog.open) dialog.replaceChildren();
    resizeBrowser();
  };
  document.body.append(dialog);

  // The app behind a modal is inert. Keep the fallback selection inside this dialog.
  async function copyReport(text, button, status) {
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      if (!dialog.open || !button.isConnected) return;
      const field = node('textarea', 'warning-clipboard');
      field.value = text;
      dialog.append(field);
      field.select();
      try { copied = document.execCommand('copy'); } catch {}
      field.remove();
      button.focus({preventScroll:true});
    }
    status.textContent = copied ? '已复制全部' : '复制失败，请检查剪贴板权限';
  }

  function issueCard(issue, index, lines, onVerify) {
    const card = node('article', 'warning-issue');
    const source = node('div', 'warning-source');
    const code = issue.code || '未提供错误码';
    const site = issue.site || '未知站点';
    source.append(node('code', 'warning-code', code), node('strong', '', site));
    if (issue.name) source.append(node('span', '', issue.name));
    if (onVerify && ['WARN-VERIFY','WARN-HTTP-403','WARN-ACTION'].includes(issue.code) && issue.verifyUrl) {
      source.append(btn(issue.code==='WARN-VERIFY'?'前往验证':issue.code==='WARN-ACTION'?'前往原站操作':'检查原站', () => {
        dialog.close();
        onVerify(issue);
      }, 'check-site result-verify'));
    }
    lines.push('', (index + 1) + '. ' + code + '  ' + site + (issue.name ? ' / ' + issue.name : ''));

    const info = node('div', 'warning-info');
    const heading = node('div', 'warning-stage');
    const stage = issue.stage || '检索';
    const counts = [`读取 ${issue.pages ?? 0} 页`, `识别 ${issue.read ?? 0} 条`, `异常 ${issue.errors ?? 0} 次`].join(' · ');
    heading.append(node('span', '', stage), node('small', '', counts));
    info.append(heading);
    lines.push('阶段　' + stage + ' · ' + counts);
    function add(label, value, cls) {
      if (!value) return;
      const row = node('p', cls);
      row.append(node('span', '', label), node('span', '', value));
      info.append(row);
      lines.push(label + '　' + value);
    }
    add('问题', issue.message, 'warning-message');
    if (issue.detail !== issue.message) add('详情', issue.detail);
    add('页面', issue.url, 'warning-url');
    add('建议', issue.advice, 'warning-advice');
    card.append(source, info);
    return card;
  }

  return function showWarnings({keyword, time, version, condition, total, scanned, issues = []}, onVerify) {
    const heading = node('header', 'warning-heading');
    const title = node('h2', '', '搜索异常报告');
    title.id = 'warningTitle';
    const count = issues.length + ' 项问题';
    const stamp = ['光影箱庭', version, time].filter(Boolean).join(' · ');
    const close = btn('', () => dialog.close(), '', 'close');
    close.id = 'warningClose';
    close.setAttribute('aria-label', '关闭异常报告');
    heading.append(icon('error'), title, node('strong', '', count), node('small', '', stamp), close);

    const summary = node('div');
    summary.id = 'warningSummary';
    const stats = `扫描 ${scanned ?? 0} 条 · 生成 ${total ?? 0} 张卡片`;
    const query = keyword || '未指定';
    const filter = condition || '默认';
    summary.append(node('span', '', '搜索词'), node('strong', '', query), node('span', '', stats),
      node('span', '', '搜索条件'), node('span', '', filter));
    const lines = ['光影箱庭 · 搜索异常报告 · ' + count, stamp, '搜索词　' + query, '搜索条件　' + filter, stats];

    const list = node('div');
    list.id = 'warningList';
    list.tabIndex = 0;
    list.setAttribute('role', 'region');
    list.setAttribute('aria-label', '异常明细');
    issues.forEach((issue, i) => list.append(issueCard(issue, i, lines, onVerify)));
    if (!issues.length) list.append(node('p', '', '暂无异常明细'));

    const footer = node('footer', 'warning-footer');
    const status = node('span');
    status.id = 'warningStatus';
    status.setAttribute('role', 'status');
    const detail = lines.join('\n');
    const copy = btn('复制全部', () => copyReport(detail, copy, status), 'primary', 'stack');
    copy.id = 'warningCopy';
    const save = faultReports.download('LG-WEB', detail, status);
    save.id = 'warningDownload';
    footer.append(icon('lock'), node('span', '', '日志含搜索词和站点，仅保存在本机。'), status, copy, save);
    if(issues.length)faultReports.offer(footer,issues.map(i=>i.code||'WARN-UNKNOWN'),detail).id='submitWarning';

    dialog.replaceChildren(heading, summary, list, footer);
    if (!dialog.open) dialog.showModal();
    resizeBrowser();
  };
})();
