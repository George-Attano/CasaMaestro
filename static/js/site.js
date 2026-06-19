(() => {
  const copyButton = document.getElementById("copy-bibtex");
  const bibtex = document.getElementById("bibtex-code");

  if (!copyButton || !bibtex) {
    return;
  }

  const originalLabel = copyButton.textContent;

  copyButton.addEventListener("click", async () => {
    const text = bibtex.textContent.trim();
    try {
      await navigator.clipboard.writeText(text);
      copyButton.textContent = "Copied";
    } catch (error) {
      const range = document.createRange();
      range.selectNodeContents(bibtex);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copyButton.textContent = "Selected";
    }

    window.setTimeout(() => {
      copyButton.textContent = originalLabel;
    }, 1600);
  });
})();
