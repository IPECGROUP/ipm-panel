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
      // PDF.js registers the embedded fonts in the opener. Finish drawing
      // there before transferring the pixels to the print document.
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      page.cleanup();
      const image = sheet.ownerDocument.createElement("img");
      image.className = "attachment-image";
      image.src = canvas.toDataURL("image/png");
      canvas.width = canvas.height = 0;
      copy.querySelector("[data-pdf-preview]").replaceWith(image);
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
  async function prepare(doc) {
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
  }
  button.addEventListener("click", async () => {
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "آماده‌سازی برای چاپ…";
    try {
      // Keep the native viewer and its scroll position intact in the popup.
      let target = popup;
      if (doc.querySelector(".attachment-pdf")) {
        doc.getElementById("supply-print-frame")?.remove();
        const frame = doc.createElement("iframe");
        frame.id = "supply-print-frame";
        frame.title = "چاپ درخواست تأمین";
        frame.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0";
        doc.body.append(frame);
        target = frame.contentWindow;
        const printDoc = frame.contentDocument;
        printDoc.title = doc.title;
        printDoc.documentElement.lang = "fa";
        printDoc.documentElement.dir = "rtl";
        printDoc.head.append(doc.querySelector("style").cloneNode(true));
        for (const sheet of doc.querySelectorAll("article.sheet")) {
          const copy = sheet.cloneNode(true);
          const viewer = copy.querySelector(".attachment-pdf");
          if (viewer) {
            const placeholder = printDoc.createElement("span");
            placeholder.dataset.pdfPreview = "";
            viewer.replaceWith(placeholder);
          }
          printDoc.body.append(copy);
        }
        target.addEventListener("afterprint", () => setTimeout(() => frame.remove(), 500), { once: true });
      }
      await prepare(target.document);
      if (popup.closed) return;
      target.focus();
      target.print();
    } catch (error) {
      console.error("Unable to print supply request", error);
      doc.getElementById("supply-print-frame")?.remove();
      popup.alert("چاپ درخواست تأمین ممکن نشد. لطفاً دوباره تلاش کنید.");
    } finally {
      button.textContent = label;
      button.disabled = false;
    }
  });
}
