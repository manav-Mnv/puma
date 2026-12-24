import appJson from '../../../app.json';
import assetLinks from '../../../public/.well-known/assetlinks.json';

import { checkinUrl, verifyUrl, WEB_URL } from '@/constants/links';
import { linkToKeep } from '@/lib/pending-link';
import { androidAppUrl, appPathFromQr } from '@/lib/qr-link';

jest.mock('expo-router', () => ({}));

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const CODE = '3f2a9c0d1e4b5a6978879605a4b3c2d1';

describe('appPathFromQr', () => {
  it('opens every QR that EDGE prints inside the app', () => {
    expect(appPathFromQr(checkinUrl(ID, CODE))).toBe(`/checkin/${ID}?c=${CODE}`);
    expect(appPathFromQr(verifyUrl('EDGE-ABCDEF1234'))).toBe('/verify/EDGE-ABCDEF1234');
    expect(appPathFromQr(`${WEB_URL}/event/${ID}`)).toBe(`/event/${ID}`);
    expect(appPathFromQr(`edgepu://checkin/${ID}?c=${CODE}`)).toBe(`/checkin/${ID}?c=${CODE}`);
  });

  it.each([
    'https://evil.example/checkin/' + ID + '?c=' + CODE,
    `${WEB_URL}.evil.example/checkin/${ID}?c=${CODE}`,
    `${WEB_URL}/super`,
    `${WEB_URL}/checkin/${ID}?c=${CODE}&next=//evil.example`,
    `${WEB_URL}/checkin/../super?c=${CODE}`,
    'edge:ticket:' + CODE,
    'javascript:alert(1)',
    '',
  ])('refuses %s', (text) => expect(appPathFromQr(text)).toBeNull());
});

describe('Android app links', () => {
  const [filter] = appJson.expo.android.intentFilters;

  it('sends every EDGE QR to the installed app, not the browser', () => {
    expect(filter.autoVerify).toBe(true);
    for (const url of [checkinUrl(ID, CODE), verifyUrl('EDGE-ABCDEF1234'), `${WEB_URL}/event/${ID}`]) {
      const { hostname, pathname } = new URL(url);
      expect(filter.data.some((d) => d.host === hostname && pathname.startsWith(d.pathPrefix))).toBe(true);
    }
  });

  it('is vouched for by the website', () => {
    expect(assetLinks[0].target.package_name).toBe(appJson.expo.android.package);
    expect(assetLinks[0].target.sha256_cert_fingerprints[0]).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  });

  it('leaves the site root alone, so web sign-in still returns to the browser', () => {
    expect(filter.data.every((d) => d.pathPrefix.length > 1)).toBe(true);
  });

  it('has a browser button that falls back to the website', () => {
    const url = androidAppUrl(`/checkin/${ID}?c=${CODE}`);
    expect(url).toContain(`intent://checkin/${ID}?c=${CODE}#Intent;scheme=edgepu;package=com.edgeparul.app;`);
    expect(url).toContain(encodeURIComponent(checkinUrl(ID, CODE)));
  });
});

describe('linkToKeep', () => {
  it('keeps check-in codes and shared events through sign-in', () => {
    expect(linkToKeep(`/checkin/${ID}`, CODE)).toBe(`/checkin/${ID}?c=${CODE}`);
    expect(linkToKeep(`/event/${ID}`)).toBe(`/event/${ID}`);
  });
  it('ignores everything else', () => {
    expect(linkToKeep('/checkin')).toBeNull();
    expect(linkToKeep(`/checkin/${ID}`)).toBeNull();
    expect(linkToKeep(`/event/${ID}/scan`)).toBeNull();
    expect(linkToKeep('/sign-in')).toBeNull();
  });
});
