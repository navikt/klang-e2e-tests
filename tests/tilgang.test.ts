import { expect, type Page } from '@playwright/test';
import { UI_DOMAIN } from '@/config/env';
import { getAttachmentLink, TEST_ATTACHMENTS, verifyAttachmentLink } from '@/fixtures/attachments';
import {
  CaseFileErrorStatus,
  CaseFileType,
  verifyCaseFileErrorPage,
  verifyCaseFileErrorResponse,
} from '@/fixtures/case-file-error-page';
import { getAttachmentPath, getCaseInnsendingPdfPath, getCasePdfPath, Language } from '@/fixtures/case-files';
import { Innsendingsytelse } from '@/fixtures/innsendingsytelse';
import { NAV_KLAGE_URL } from '@/fixtures/not-found-page';
import { test } from '@/fixtures/registrering/fixture';
import type { KlangCase } from '@/fixtures/registrering/klang-case';
import { logInInNewContext } from '@/fixtures/registrering/login';
import { Type } from '@/fixtures/registrering/shared-state';
import { FALSK_ONKEL, TEST_USER, type User } from '@/testdata/user';

const LANGUAGES = [Language.NB, Language.NN, Language.EN];
const CASE_PAGES = ['begrunnelse', 'oppsummering', 'innsending', 'kvittering'];

interface OwnedCase {
  caseId: string;
  attachmentId: string;
}

const AKTUELL_PAUSEFISK = TEST_USER;

/** Not used by other tests, since creating a case deletes any existing draft for the same user and ytelse. */
const YTELSE = Innsendingsytelse.GRAVFERDSSTONAD;

const getName = ({ firstName, lastName }: User) => `${firstName} ${lastName}`;

/** Creates a logged-in case with attachments as the user of the given page. */
const createCaseWithAttachments = async (klangCase: KlangCase, page: Page): Promise<OwnedCase> => {
  await klangCase.createLoggedInCase(Type.Klage, YTELSE);
  await klangCase.begrunnelse.uploadAttachments();

  const caseId = klangCase.getCaseId();
  const [attachment] = TEST_ATTACHMENTS;
  const attachmentId = await verifyAttachmentLink(
    getAttachmentLink(page.locator('main'), attachment),
    Language.NB,
    caseId,
  );

  return { caseId, attachmentId };
};

/** Verifies that the user of the given page cannot see the case, nor get any of its files. */
const verifyNoAccess = async (page: Page, { caseId, attachmentId }: OwnedCase) => {
  await test.step('API responds 404 for the case', async () => {
    const response = await page.request.get(`${UI_DOMAIN}/api/klage-dittnav-api/api/klanker/${caseId}`);

    expect(response.status()).toBe(404);
  });

  await test.step('Case pages redirect to nav.no/klage', async () => {
    // nav.no/klage in dev is behind an employee login, so stop at the redirect.
    await page.route(`${NAV_KLAGE_URL}**`, (route) => route.fulfill({ status: 200, body: 'nav.no/klage' }));

    for (const casePage of CASE_PAGES) {
      await page.goto(`${UI_DOMAIN}/nb/sak/${caseId}/${casePage}`);
      await page.waitForURL(`${NAV_KLAGE_URL}**`);
    }

    await page.unroute(`${NAV_KLAGE_URL}**`);
  });

  await test.step('Attachments and PDFs give 404 without file content', async () => {
    const status = CaseFileErrorStatus.NOT_FOUND;

    for (const lang of LANGUAGES) {
      const files = [
        { path: getAttachmentPath(lang, caseId, attachmentId), fileType: CaseFileType.ATTACHMENT },
        { path: getCasePdfPath(lang, caseId), fileType: CaseFileType.PDF },
        { path: getCaseInnsendingPdfPath(lang, caseId), fileType: CaseFileType.INNSENDING_PDF },
      ];

      for (const { path, fileType } of files) {
        await verifyCaseFileErrorResponse(page.request, { path, status });
        await verifyCaseFileErrorPage(page, { lang, path, fileType, status });
      }
    }
  });
};

test.describe('Tilgang til andres saker', () => {
  test.slow();

  test(`${getName(FALSK_ONKEL)} får ikke se saken, vedlegg eller PDF-er til ${getName(AKTUELL_PAUSEFISK)}`, async ({
    klangCase,
    page,
    browser,
  }) => {
    const aktuellPausefiskCase = await test.step(`Create case with attachments as ${getName(AKTUELL_PAUSEFISK)}`, () =>
      createCaseWithAttachments(klangCase, page));

    const falskOnkel = await test.step(`Log in as ${getName(FALSK_ONKEL)}`, () =>
      logInInNewContext(browser, FALSK_ONKEL.id));

    try {
      await verifyNoAccess(falskOnkel.page, aktuellPausefiskCase);
    } finally {
      await falskOnkel.context.close();
    }
  });
});
