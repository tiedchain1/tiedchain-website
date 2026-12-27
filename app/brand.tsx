import React from "react";

export function Brand(){
  return <span className="brand">
    <img src={(typeof window!=="undefined"&&window.tcEmbedded?.logo)||"/assets/tiedchain-logo.jpg"} width={744} height={922}
      alt="TiedChain — Smart Supply Predicts Future" />
  </span>;
}
