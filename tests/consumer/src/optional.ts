import { UiChatShell, PdfViewer, AppStepper } from '@amirjalili1374/ui-kit';

export async function verifyOptionalEntries() {
  const [chat, pdf, stepper] = await Promise.all([
    import('@amirjalili1374/ui-kit/chat'),
    import('@amirjalili1374/ui-kit/pdf-viewer'),
    import('@amirjalili1374/ui-kit/stepper')
  ]);
  if (chat.UiChatShell !== UiChatShell || pdf.PdfViewer !== PdfViewer || stepper.AppStepper !== AppStepper) {
    throw new Error('Optional entry identity mismatch');
  }
}
