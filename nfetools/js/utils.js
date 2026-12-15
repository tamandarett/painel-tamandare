"use strict";

(function (global) {
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function decodificarEntidades(s) {
    return String(s || "")
      .trim()
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;/g, "'")
      .replace(/&amp;/g, "&");
  }

  function num(v) {
    if (typeof v === "number") return isNaN(v) ? 0 : v;
    var s = String(v == null ? "" : v).trim();
    if (!s) return 0;
    // Se tiver vírgula, assume formato BR (1.234,56)
    if (s.indexOf(",") !== -1) {
      s = s.replace(/\./g, "").replace(",", ".");
    }
    var n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  function r2(v) {
    return Math.round((v + Number.EPSILON) * 100) / 100;
  }

  function brl(v) {
    return (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function qtdFmt(v) {
    return (v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 4 });
  }

  function formatarDataBR(dataStr) {
    if (!dataStr) return "";
    var s = String(dataStr).trim();
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[3] + "/" + m[2] + "/" + m[1];
    return s;
  }

  function formatarDoc(doc) {
    var d = String(doc || "").replace(/\D/g, "");
    if (d.length === 14) {
      return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
    }
    if (d.length === 11) {
      return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
    }
    return doc || "";
  }

  function formatarChave(chave) {
    var d = String(chave || "").replace(/\D/g, "");
    if (d.length === 44) {
      return d.replace(/(\d{4})(?=\d)/g, "$1 ");
    }
    return chave || "";
  }

  function proporcional(item, qtdDev) {
    var f = item.qtd > 0 ? qtdDev / item.qtd : 0;
    return {
      qtd: qtdDev,
      vProd: r2(item.vProd * f),
      vDesc: r2(item.vDesc * f),
      vFrete: r2((item.vFrete || 0) * f),
      vSeg: r2((item.vSeg || 0) * f),
      vOutro: r2((item.vOutro || 0) * f),
      vIPI: r2((item.vIPI || 0) * f),
      vBC: r2(item.vBC * f),
      vICMS: r2(item.vICMS * f),
      vBCST: r2((item.vBCST || 0) * f),
      vICMSST: r2((item.vICMSST || 0) * f),
      vBCIBSCBS: r2((item.vBCIBSCBS || 0) * f),
      vIBS: r2((item.vIBS || 0) * f),
      vCBS: r2((item.vCBS || 0) * f)
    };
  }

  // Venda interestadual: algum item com CFOP comecando com 6 (ex.: 6.102, 6.404).
  function ehInterestadual(nota) {
    return !!(
      nota &&
      nota.itens &&
      nota.itens.some(function (it) {
        return String(it.cfop || "").indexOf("6") === 0;
      })
    );
  }

  global.EspelhoUtils = {
    ehInterestadual: ehInterestadual,
    esc: esc,
    decodificarEntidades: decodificarEntidades,
    num: num,
    r2: r2,
    brl: brl,
    qtdFmt: qtdFmt,
    formatarDataBR: formatarDataBR,
    formatarDoc: formatarDoc,
    formatarChave: formatarChave,
    proporcional: proporcional
  };
})(window);
