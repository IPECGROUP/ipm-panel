import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// The browser's embedded PDF viewer cannot print its pages as part of the form.
async function renderAttachment(placeholder) {
  const sheet = placeholder.closest(".attachment-page");
  const url = sheet.querySelector(".original-file").href;
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const task = pdfjs.getDocument({ url, withCredentials: true });
  const timer = setTimeout(() => task.destroy(), 30000);
  try {
    const pdf = await task.promise;
    clearTimeout(timer);
    const pages = sheet.ownerDocument.createDocumentFragment();
    for (let n = 1; n <= pdf.numPages; n++) {
      if (sheet.ownerDocument.defaultView?.closed) return;
      const page = await pdf.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2, 2000 / Math.max(size.width, size.height)) });
      const copy = sheet.cloneNode(true);
      const canvas = sheet.ownerDocument.createElement("canvas");
      canvas.className = "attachment-image";
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      page.cleanup();
      copy.querySelector("[data-pdf-preview]").replaceWith(canvas);
      copy.querySelector(".attachment-header span").append(`، صفحه ${n.toLocaleString("fa-IR")} از ${pdf.numPages.toLocaleString("fa-IR")}`);
      pages.append(copy);
    }
    sheet.replaceWith(pages);
  } finally {
    clearTimeout(timer);
    await task.destroy();
  }
}

export function bindSupplyPrintPreview(popup) {
  const doc = popup.document;
  const button = doc.getElementById("print-document");
  doc.getElementById("close-preview").addEventListener("click", () => popup.close());
  const ready = (async () => {
    for (const placeholder of doc.querySelectorAll("[data-pdf-preview]")) {
      if (popup.closed) return;
      try {
        await renderAttachment(placeholder);
      } catch (error) {
        console.warn("Unable to print supply attachment", error);
        placeholder.textContent = "این پیوست قابل چاپ نیست. فایل اصلی را جداگانه بررسی کنید.";
      }
    }
    // A slow logo or font must not keep the print button disabled indefinitely.
    await Promise.race([
      Promise.all([doc.fonts?.ready, ...Array.from(doc.images, image => image.decode().catch(() => {}))]),
      new Promise(resolve => setTimeout(resolve, 3000)),
    ]);
  })();
  button.addEventListener("click", async () => {
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "آماده‌سازی برای چاپ…";
    try {
      await ready;
      if (popup.closed) return;
      popup.focus();
      popup.print();
    } catch (error) {
      console.error("Unable to print supply request", error);
      popup.alert("چاپ درخواست تأمین ممکن نشد. لطفاً دوباره تلاش کنید.");
    } finally {
      button.textContent = label;
      button.disabled = false;
    }
  });
}
