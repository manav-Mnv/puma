import { toCsv } from '../csv';

describe('toCsv', () => {
  it('quotes fields and escapes quotes and commas', () => {
    expect(toCsv([{ name: 'Ravi "R" Shah', id: '25UG024310', course: 'B.Tech, CSE' }])).toBe(
      '"name","id","course"\r\n"Ravi ""R"" Shah","25UG024310","B.Tech, CSE"'
    );
  });

  it('renders empty values for null', () => {
    expect(toCsv([{ a: null, b: undefined }])).toBe('"a","b"\r\n"",""');
  });

  it('returns nothing for no rows', () => {
    expect(toCsv([])).toBe('');
  });
});

test('cells that Excel would run as a formula get a leading quote mark', () => {
  const csv = toCsv([{ '=head': '=1+1', b: '+91', c: '-x', d: '@a', e: '\tb', f: '\rc', g: 'a=b', h: -2 }]);
  expect(csv).toBe(`"'=head","b","c","d","e","f","g","h"\r\n"'=1+1","'+91","'-x","'@a","'\tb","'\rc","a=b","-2"`);
});

test('long numbers stay text in Excel; shorter ones and typed formulas are untouched', () => {
  const csv = toCsv([{ a: '2503031461401', b: '123456789012', c: '12345678901', d: 2503031461401, e: '=2503031461401' }]);
  expect(csv.split('\r\n')[1]).toBe(
    `"=""2503031461401""","=""123456789012""","12345678901","2503031461401","'=2503031461401"`,
  );
});
