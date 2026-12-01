async function waitForImages(container: HTMLElement): Promise<void> {
  const images = Array.from(container.querySelectorAll('img'));
  await Promise.allSettled(
    images.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 3500);
          const done = () => {
            window.clearTimeout(timer);
            resolve();
          };
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        });
      }
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => undefined);
      }
    })
  );
}

/**
 * Exporta um elemento DOM A4 para ficheiro .pdf real descarregado no browser.
 * Funciona mesmo em iframes e dispositivos móveis onde window.print() é bloqueado.
 */
export async function exportElementToPdf(element: HTMLElement, filename: string): Promise<void> {
  const safeFilename = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ]);

  await waitForImages(element);

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    scrollX: 0,
    scrollY: 0,
    windowWidth: Math.max(element.scrollWidth, 794),
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 6;
  const contentWidth = pageWidth - margin * 2;
  const contentHeight = pageHeight - margin * 2;

  const pageCanvasWidth = canvas.width;
  const pageCanvasHeight = Math.max(1, Math.floor((canvas.width * contentHeight) / contentWidth));

  let offsetY = 0;
  let pageIndex = 0;

  while (offsetY < canvas.height) {
    const sliceHeight = Math.min(pageCanvasHeight, canvas.height - offsetY);
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = pageCanvasWidth;
    pageCanvas.height = sliceHeight;

    const ctx = pageCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pageCanvasWidth, sliceHeight);
      ctx.drawImage(
        canvas,
        0,
        offsetY,
        pageCanvasWidth,
        sliceHeight,
        0,
        0,
        pageCanvasWidth,
        sliceHeight
      );
    }

    const sliceImg = pageCanvas.toDataURL('image/png');
    const sliceMmHeight = (sliceHeight * contentWidth) / pageCanvasWidth;

    if (pageIndex > 0) {
      pdf.addPage();
    }
    pdf.addImage(sliceImg, 'PNG', margin, margin, contentWidth, sliceMmHeight, undefined, 'FAST');

    offsetY += sliceHeight;
    pageIndex += 1;
  }

  pdf.save(safeFilename);
}
