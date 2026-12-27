// The heavy readers load only when the user requests their file type.
window.tiedchainFiles = {
  pdf:()=>import("/pdfjs/pdf.min.mjs"),
  excel:()=>import("/assets/data.mjs")
};
