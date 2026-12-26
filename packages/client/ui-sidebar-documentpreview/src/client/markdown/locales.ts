/** Markdown implementation labels and primitive chrome. */
export const zh = {
  'viewer.label': 'Markdown',
  'summary.title': '上下文摘要',
  'summary.originals': '查看原文',
  'summary.back': '返回摘要',
  'summary.position': '记录位置',
  'summary.previous': '上一条',
  'summary.next': '下一条',
  'summary.loading': '正在读取原文…',
  'summary.missing': '此记录没有可显示的原文，或当前无法读取。',
  'summary.user': '用户',
  'summary.assistant': '助手',
  'summary.tool': '工具结果',
  'summary.context': '上下文',
  'summary.omitted': '未送入摘要请求',
  'summary.expired': '此预览已失效，重新加载页面后不再保留之前窗口打开的内容',
  'code.copy': '复制',
  'code.copied': '已复制',
  'footnotes': '脚注',
} satisfies Record<string, string>

/** Markdown namespace keys. */
export type MarkdownPreviewKey = keyof typeof zh

/** English labels, paired with the Chinese key set. */
export const en = {
  'viewer.label': 'Markdown',
  'summary.title': 'Context summary',
  'summary.originals': 'View originals',
  'summary.back': 'Back to summary',
  'summary.position': 'Record number',
  'summary.previous': 'Previous record',
  'summary.next': 'Next record',
  'summary.loading': 'Loading original…',
  'summary.missing': 'This record is unavailable or has no displayable text.',
  'summary.user': 'User',
  'summary.assistant': 'Assistant',
  'summary.tool': 'Tool result',
  'summary.context': 'Context',
  'summary.omitted': 'Omitted from the summary request',
  'summary.expired': 'This preview is no longer available. Content from a previous window is not kept after reload.',
  'code.copy': 'Copy',
  'code.copied': 'Copied',
  'footnotes': 'Footnotes',
} satisfies Record<MarkdownPreviewKey, string>

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Markdown document renderer and its code/footnote controls. */
    documentMarkdown: MarkdownPreviewKey
  }
}

/** Japanese copy, checked against the English keys. */
export const ja = {
  'viewer.label': 'Markdown',
  'summary.title': 'コンテキストの要約',
  'summary.originals': '原文を表示',
  'summary.back': '要約に戻る',
  'summary.position': '記録番号',
  'summary.previous': '前の記録',
  'summary.next': '次の記録',
  'summary.loading': '原文を読み込み中…',
  'summary.missing': 'この記録は取得できないか、表示できるテキストがありません。',
  'summary.user': 'ユーザー',
  'summary.assistant': 'アシスタント',
  'summary.tool': 'ツール結果',
  'summary.context': 'コンテキスト',
  'summary.omitted': '要約リクエストから除外',
  'summary.expired': 'このプレビューは利用できなくなりました。以前のウィンドウで開いた内容は再読み込み後に保持されません。',
  'code.copy': 'コピー',
  'code.copied': 'コピーしました',
  'footnotes': '脚注',
} satisfies Record<keyof typeof en, string>

/** Spanish dictionary, checked against the English keys. */
export const es = {
  'viewer.label': 'Markdown',
  'summary.title': 'Resumen del contexto',
  'summary.originals': 'Ver originales',
  'summary.back': 'Volver al resumen',
  'summary.position': 'Número de registro',
  'summary.previous': 'Registro anterior',
  'summary.next': 'Registro siguiente',
  'summary.loading': 'Cargando original…',
  'summary.missing': 'Registro no disponible o sin texto visible.',
  'summary.user': 'Usuario',
  'summary.assistant': 'Asistente',
  'summary.tool': 'Resultado de herramienta',
  'summary.context': 'Contexto',
  'summary.omitted': 'Excluido de la solicitud de resumen',
  'summary.expired': 'Esta vista previa ya no está disponible. El contenido de una ventana anterior no se conserva al recargar.',
  'code.copy': 'Copiar',
  'code.copied': 'Copiado',
  'footnotes': 'Notas a pie de página',
} satisfies Record<keyof typeof en, string>

/** French dictionary, checked against the English keys. */
export const fr = {
  'viewer.label': 'Markdown',
  'summary.title': 'Résumé du contexte',
  'summary.originals': 'Voir les originaux',
  'summary.back': 'Retour au résumé',
  'summary.position': 'Numéro de l’entrée',
  'summary.previous': 'Entrée précédente',
  'summary.next': 'Entrée suivante',
  'summary.loading': 'Chargement…',
  'summary.missing': 'Entrée indisponible ou sans texte à afficher.',
  'summary.user': 'Utilisateur',
  'summary.assistant': 'Assistant',
  'summary.tool': 'Résultat de l’outil',
  'summary.context': 'Contexte',
  'summary.omitted': 'Exclu de la demande de résumé',
  'summary.expired': 'Cet aperçu n’est plus disponible. Le contenu d’une fenêtre précédente n’est pas conservé après un rechargement.',
  'code.copy': 'Copier',
  'code.copied': 'Copié',
  'footnotes': 'Notes de bas de page',
} satisfies Record<keyof typeof en, string>

/** German dictionary, checked against the English keys. */
export const de = {
  'viewer.label': 'Markdown',
  'summary.title': 'Kontextzusammenfassung',
  'summary.originals': 'Originale anzeigen',
  'summary.back': 'Zurück zur Zusammenfassung',
  'summary.position': 'Eintragsnummer',
  'summary.previous': 'Vorheriger Eintrag',
  'summary.next': 'Nächster Eintrag',
  'summary.loading': 'Original wird geladen…',
  'summary.missing': 'Eintrag nicht verfügbar oder ohne anzeigbaren Text.',
  'summary.user': 'Benutzer',
  'summary.assistant': 'Assistent',
  'summary.tool': 'Werkzeugergebnis',
  'summary.context': 'Kontext',
  'summary.omitted': 'Bei der Zusammenfassung ausgelassen',
  'summary.expired': 'Diese Vorschau ist nicht mehr verfügbar. Inhalte aus einem früheren Fenster bleiben nach dem Neuladen nicht erhalten.',
  'code.copy': 'Kopieren',
  'code.copied': 'Kopiert',
  'footnotes': 'Fußnoten',
} satisfies Record<keyof typeof en, string>

/** Russian dictionary, checked against the English keys. */
export const ru = {
  'viewer.label': 'Markdown',
  'summary.title': 'Сводка контекста',
  'summary.originals': 'Оригиналы',
  'summary.back': 'К сводке',
  'summary.position': 'Номер записи',
  'summary.previous': 'Предыдущая запись',
  'summary.next': 'Следующая запись',
  'summary.loading': 'Загрузка…',
  'summary.missing': 'Запись недоступна или не содержит текста.',
  'summary.user': 'Пользователь',
  'summary.assistant': 'Ассистент',
  'summary.tool': 'Результат инструмента',
  'summary.context': 'Контекст',
  'summary.omitted': 'Не вошло в запрос на сжатие',
  'summary.expired': 'Этот предпросмотр больше недоступен. Содержимое из предыдущего окна не сохраняется после перезагрузки.',
  'code.copy': 'Копировать',
  'code.copied': 'Скопировано',
  'footnotes': 'Сноски',
} satisfies Record<keyof typeof en, string>

/** Portuguese dictionary, checked against the English keys. */
export const pt = {
  'viewer.label': 'Markdown',
  'summary.title': 'Resumo do contexto',
  'summary.originals': 'Ver originais',
  'summary.back': 'Voltar ao resumo',
  'summary.position': 'Número do registro',
  'summary.previous': 'Registro anterior',
  'summary.next': 'Próximo registro',
  'summary.loading': 'Carregando original…',
  'summary.missing': 'Registro indisponível ou sem texto para exibir.',
  'summary.user': 'Usuário',
  'summary.assistant': 'Assistente',
  'summary.tool': 'Resultado da ferramenta',
  'summary.context': 'Contexto',
  'summary.omitted': 'Excluído da solicitação de resumo',
  'summary.expired': 'Esta visualização não está mais disponível. O conteúdo de uma janela anterior não é mantido após recarregar.',
  'code.copy': 'Copiar',
  'code.copied': 'Copiado',
  'footnotes': 'Notas de rodapé',
} satisfies Record<keyof typeof en, string>
