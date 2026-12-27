/** Object 1 first. */
const OBJECTS = [
  `<< /Type /Catalog /Pages 2 0 R /Outlines 10 0 R /Metadata 14 0 R
    /AcroForm << /DA (/F1 12 Tf 0 g) /DR << /Font << /F1 9 0 R >> >>
      /Fields [20 0 R 21 0 R 22 0 R 25 0 R 26 0 R] /XFA (old values) >>
    /PageLabels << /Nums [0 << /S /r >> 1 << /P (A-) /S /D >>] >> >>`,

  // The pages, whose heights are different, with the text of each one
  `<< /Type /Pages /Count 3 /Kids [3 0 R 4 0 R 5 0 R] /MediaBox [0 0 300 400]
    /Resources << /Font << /F1 9 0 R >> /XObject << /Im 15 0 R >> >> >>`,
  `<< /Type /Page /Parent 2 0 R /Contents 6 0 R
    /Annots [16 0 R 17 0 R 18 0 R 19 0 R] >>`,
  `<< /Type /Page /Parent 2 0 R /Contents 7 0 R /MediaBox [0 0 300 500]
    /Annots [20 0 R 21 0 R 23 0 R 24 0 R 25 0 R 26 0 R] /Tabs /R >>`,
  '<< /Type /Page /Parent 2 0 R /Contents 8 0 R /MediaBox [0 0 300 600] >>',
  createStream('', 'BT /F1 20 Tf 50 350 Td (First text) Tj ET'),
  createStream(
    '',
    'BT /F1 20 Tf 50 450 Td (Second text) Tj ET q 60 0 0 60 50 20 cm /Im Do Q',
  ),
  createStream('', 'BT /F1 20 Tf 50 550 Td (Third text) Tj ET'),
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',

  // The outline: 1, 2 with 2.1 on the third page, 3
  '<< /Type /Outlines /First 11 0 R /Last 12 0 R /Count 3 >>',
  '<< /Title (One) /Parent 10 0 R /Next 12 0 R /Dest [3 0 R /XYZ 0 300 0] >>',
  `<< /Title (Two) /Parent 10 0 R /Prev 11 0 R /First 13 0 R /Last 13 0 R
    /Count 1 /A << /S /GoTo /D [4 0 R /Fit] >> >>`,
  '<< /Title (Three) /Parent 12 0 R /Dest [5 0 R /FitH 500] >>',

  createStream(
    '/Type /Metadata /Subtype /XML',
    '<x:xmpmeta><xmp:ModifyDate>2001-01-01T00:00:00Z</xmp:ModifyDate></x:xmpmeta>',
  ),
  createStream(
    '/Type /XObject /Subtype /Image /Width 4 /Height 4 /ColorSpace 29 0 R /BitsPerComponent 8',
    'secret picture !',
  ),

  // Links: to the second page, to a website, to a script, to a file
  createLink('/Dest [4 0 R /XYZ null 400 null]'),
  createLink('/A << /S /URI /URI (https://example.com/page) >>'),
  createLink('/A << /S /JavaScript /JS (app.alert\\(1\\)) >>'),
  createLink('/A << /S /Launch /F (program.exe) >>'),

  // Fields: a text, a box to check, two radio buttons, a combo box, a text that cannot be changed
  createField(
    '/FT /Tx /T (name) /TU (Your name) /MaxLen 10 /V () /Ff 2',
    '50 400 150 420',
  ),
  createField(
    '/FT /Btn /T (agree) /V /Off /AS /Off /AP << /N << /Yes 27 0 R /Off 28 0 R >> >>',
    '200 400 220 420',
  ),
  '<< /FT /Btn /Ff 49152 /T (size) /V /Off /Kids [23 0 R 24 0 R] >>',
  createField(
    '/Parent 22 0 R /AS /Off /AP << /N << /Small 27 0 R /Off 28 0 R >> >>',
    '50 350 70 370',
  ),
  createField(
    '/Parent 22 0 R /AS /Off /AP << /N << /Large 27 0 R /Off 28 0 R >> >>',
    '100 350 120 370',
  ),
  createField(
    '/FT /Ch /Ff 131072 /T (color) /Opt [[(r) (Red)] [(g) (Green)]] /V (r)',
    '150 350 250 370',
  ),
  createField('/FT /Tx /T (total) /V (42) /Ff 1', '50 300 150 320'),
  createStream(
    '/Type /XObject /Subtype /Form /BBox [0 0 20 20]',
    '4 4 12 12 re f',
  ),
  createStream(
    '/Type /XObject /Subtype /Form /BBox [0 0 20 20]',
    '1 1 18 18 re S',
  ),

  // The colors of the picture
  '/DeviceGray',
];

export function createStream(properties: string, data: string): string {
  return `<< ${properties} /Length ${data.length} >>\nstream\n${data}\nendstream`;
}

/** From its objects, or by default three pages with what the real files have around theirs: outline, links, form, numbers of the pages. */
export function createTestFile(objects = OBJECTS): Uint8Array {
  let text = '%PDF-1.7\n';
  const positions = objects.map((object, index) => {
    const position = text.length;
    text += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return position;
  });
  const entries = positions.map(
    (position) => `${String(position).padStart(10, '0')} 00000 n \n`,
  );
  const size = objects.length + 1;

  return new TextEncoder().encode(
    `${text}xref\n0 ${size}\n0000000000 65535 f \n${entries.join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${text.length}\n%%EOF\n`,
  );
}

function createField(properties: string, rectangle: string): string {
  return `<< /Type /Annot /Subtype /Widget /F 4 /Rect [${rectangle}] ${properties} >>`;
}

function createLink(target: string): string {
  return `<< /Type /Annot /Subtype /Link /Rect [50 200 150 220] ${target} >>`;
}
