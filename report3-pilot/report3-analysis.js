(function (root) {
  'use strict';

  function summarize(report, throughKey) {
    const roster = Array.isArray(report.roster) ? report.roster : [];
    const allLessons = Array.isArray(report.lessons) ? report.lessons : [];
    const last = allLessons.findIndex(lesson => lesson.lesson_key === throughKey);
    const lessons = allLessons.slice(0, last < 0 ? 0 : last + 1);
    const best = new Map((report.best || []).map(result =>
      [`${result.code}|${result.lesson_key}`, result]));
    const rows = lessons.map((lesson, index) => {
      let perfect = 0;
      let below = 0;
      const missing = [];
      for (const person of roster) {
        const result = best.get(`${person.code}|${lesson.lesson_key}`);
        if (!result) missing.push(person);
        else if (result.score !== null && result.total !== null &&
          Number(result.score) === Number(result.total)) perfect++;
        else below++;
      }
      return {
        lesson_key: lesson.lesson_key,
        title: lesson.lesson_title || `Тест ${index + 1}`,
        index: index + 1,
        perfect,
        below,
        missing,
        completed: perfect + below,
      };
    });
    const expected = roster.length * rows.length;
    const perfect = rows.reduce((sum, row) => sum + row.perfect, 0);
    const below = rows.reduce((sum, row) => sum + row.below, 0);
    const missing = rows.reduce((sum, row) => sum + row.missing.length, 0);
    const withoutGaps = rows.length ? roster.filter(person => rows.every(lesson =>
      best.has(`${person.code}|${lesson.lesson_key}`))).length : 0;
    return {
      group: report.group || '',
      subject: report.displaySubject || report.subject || '',
      roster,
      rows,
      expected,
      perfect,
      below,
      missing,
      withoutGaps,
      completed: perfect + below,
    };
  }

  function copyText(summary, lessonKey, teacher) {
    const lesson = summary.rows.find(row => row.lesson_key === lessonKey);
    if (!lesson) return '';
    const lines = [
      'Отчёт №3 · Кто не прошёл тест',
      `Группа: ${summary.group}`,
      `Преподаватель: ${teacher}`,
      `Предмет: ${summary.subject}`,
      `Тест: ${lesson.index}. ${lesson.title}`,
      `Учеников: ${summary.roster.length}`,
      `Результат 100%: ${lesson.perfect}`,
      `Результат ниже 100%: ${lesson.below}`,
      `Нет результата: ${lesson.missing.length}`,
      '',
      'Нет результата:',
      ...lesson.missing.map((person, index) => `${index + 1}. ${person.name} · код ${person.code}`),
    ];
    if (!lesson.missing.length) lines.push('Все ученики прошли этот тест.');
    return lines.join('\n');
  }

  const enc = new TextEncoder();
  const xmlEscape = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[char]);
  const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

  function worksheet(rows, widths) {
    const columns = `<cols>${widths.map((width, index) =>
      `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>`;
    const data = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, colIndex) => {
      if (value === null || value === undefined || value === '') return '';
      let col = '';
      for (let n = colIndex + 1; n > 0; n = Math.floor((n - 1) / 26))
        col = String.fromCharCode(65 + (n - 1) % 26) + col;
      const address = `${col}${rowIndex + 1}`;
      if (typeof value === 'number') return `<c r="${address}"><v>${value}</v></c>`;
      return `<c r="${address}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
    }).join('')}</row>`).join('');
    return `${xmlHeader}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${columns}<sheetData>${data}</sheetData></worksheet>`;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function zip(files) {
    const chunks = [];
    const central = [];
    let offset = 0;
    let centralSize = 0;
    for (const [filename, body] of files) {
      const name = enc.encode(filename);
      const bytes = enc.encode(body);
      const crc = crc32(bytes);
      const local = new Uint8Array(30 + name.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, bytes.length, true);
      lv.setUint32(22, bytes.length, true);
      lv.setUint16(26, name.length, true);
      local.set(name, 30);
      chunks.push(local, bytes);

      const record = new Uint8Array(46 + name.length);
      const cv = new DataView(record.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, bytes.length, true);
      cv.setUint32(24, bytes.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true);
      record.set(name, 46);
      central.push(record);
      centralSize += record.length;
      offset += local.length + bytes.length;
    }
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, end], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  function workbook(summary, teacher) {
    const overview = [
      ['Отчёт №3 · Кто не прошёл тест'],
      ['Группа', summary.group],
      ['Преподаватель', teacher],
      ['Предмет', summary.subject],
      ['Учтено тестов', summary.rows.length],
      ['Учеников', summary.roster.length],
      ['Ожидаемых результатов', summary.expected],
      ['Результатов 100%', summary.perfect],
      ['Результатов ниже 100%', summary.below],
      ['Нет результата', summary.missing],
      ['Без пропусков по выбранным тестам', summary.withoutGaps],
      [],
      ['№ теста', 'Название теста', '100%', 'Ниже 100%', 'Нет результата', 'Всего учеников'],
      ...summary.rows.map(row => [row.index, row.title, row.perfect, row.below, row.missing.length, summary.roster.length]),
    ];
    const missing = [
      ['Отчёт №3 · Пофамильный список без результата'],
      ['Группа', summary.group],
      ['Преподаватель', teacher],
      ['Предмет', summary.subject],
      [],
      ['№ теста', 'Название теста', '№ в группе', 'ФИО', 'Код'],
      ...summary.rows.flatMap(row => row.missing.map(person => [
        row.index, row.title, person.number, person.name, person.code,
      ])),
    ];
    const contentTypes = `${xmlHeader}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;
    const rootRels = `${xmlHeader}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
    const book = `${xmlHeader}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Сводка" sheetId="1" r:id="rId1"/><sheet name="Нет результата" sheetId="2" r:id="rId2"/></sheets></workbook>`;
    const bookRels = `${xmlHeader}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>`;
    return zip([
      ['[Content_Types].xml', contentTypes],
      ['_rels/.rels', rootRels],
      ['xl/workbook.xml', book],
      ['xl/_rels/workbook.xml.rels', bookRels],
      ['xl/worksheets/sheet1.xml', worksheet(overview, [17, 48, 16, 20, 20, 20])],
      ['xl/worksheets/sheet2.xml', worksheet(missing, [17, 48, 16, 50, 16])],
    ]);
  }

  function matrix(report, from, to) { const lessons=(report.lessons||[]).slice(from,to+1); const best=new Map((report.best||[]).map(result=>[`${result.code}|${result.lesson_key}`,result])); const roster=(report.roster||[]).filter(person=>lessons.some(lesson=>!best.has(`${person.code}|${lesson.lesson_key}`))); return {group:report.group||'',subject:report.displaySubject||report.subject||'',lessons,roster,best,from,to}; }

  function matrixRows(summary) { return summary.roster.map(person=>[person.number,person.name,person.code,...summary.lessons.map(lesson=>{ const result=summary.best.get(`${person.code}|${lesson.lesson_key}`); return result?`${result.score}/${result.total}`:'—'; })]); }

  function matrixText(summary) { const lines=['Отчёт №3 · Кто не прошёл',`Группа: ${summary.group}`,`Предмет: ${summary.subject}`,`Уроки: ${summary.from+1}–${summary.to+1}`,'',['№','Ученик','Код',...summary.lessons.map((lesson,index)=>`${summary.from+index+1}. ${lesson.lesson_title}`)].join('\t'),...matrixRows(summary).map(row=>row.join('\t'))]; if(!summary.roster.length)lines.push('Все ученики прошли выбранные тесты.'); return lines.join('\n'); }

  function matrixWorkbook(summary) { const rows=[['Отчёт №3 · Кто не прошёл'],['Группа',summary.group],['Предмет',summary.subject],['Уроки',`${summary.from+1}–${summary.to+1}`],[],['№','Ученик','Код',...summary.lessons.map((lesson,index)=>`${summary.from+index+1}. ${lesson.lesson_title}`)],...matrixRows(summary)]; if(!summary.roster.length)rows.push(['Все ученики прошли выбранные тесты.']); const contentTypes=`${xmlHeader}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`; const rootRels=`${xmlHeader}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`; const book=`${xmlHeader}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Кто не прошёл" sheetId="1" r:id="rId1"/></sheets></workbook>`; const bookRels=`${xmlHeader}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`; return zip([['[Content_Types].xml',contentTypes],['_rels/.rels',rootRels],['xl/workbook.xml',book],['xl/_rels/workbook.xml.rels',bookRels],['xl/worksheets/sheet1.xml',worksheet(rows,[12,48,14,...summary.lessons.map(()=>18)])]]); }

  root.Report3 = { summarize, copyText, workbook, matrix, matrixRows, matrixText, matrixWorkbook };
})(typeof window === 'undefined' ? globalThis : window);
