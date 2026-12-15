"use strict";

(function (global) {
  var U = global.EspelhoUtils;

  var EXEMPLO_XML =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe35261200000000000000550010000012341000012345">' +
    "<ide><nNF>1234</nNF><serie>1</serie><natOp>VENDA</natOp><tpNF>1</tpNF><dhEmi>2026-12-10T09:30:00-03:00</dhEmi></ide>" +
    "<emit><CNPJ>00000000000000</CNPJ><xNome>TAMANDARE TINTAS DE INDAIATUBA LTDA (EXEMPLO)</xNome><IE>353265916117</IE><CRT>3</CRT></emit>" +
    "<dest><CNPJ>11111111000111</CNPJ><xNome>CLIENTE EXEMPLO LTDA</xNome><indIEDest>1</indIEDest><IE>123456789012</IE></dest>" +
    '<det nItem="1"><prod><cProd>001</cProd><xProd>TINTA ACRILICA PREMIUM 18L BRANCO (EXEMPLO)</xProd><NCM>32091010</NCM><CFOP>5102</CFOP><uCom>UN</uCom><qCom>10.0000</qCom><vUnCom>250.0000</vUnCom><vProd>2500.00</vProd><vDesc>250.00</vDesc><xPed>998877</xPed><nItemPed>1</nItemPed></prod>' +
    "<imposto><ICMS><ICMS00><CST>00</CST><vBC>2250.00</vBC><pICMS>18.0000</pICMS><vICMS>405.00</vICMS></ICMS00></ICMS></imposto></det>" +
    '<det nItem="2"><prod><cProd>002</cProd><xProd>SOLVENTE 5L (EXEMPLO)</xProd><NCM>38140090</NCM><CFOP>5405</CFOP><uCom>UN</uCom><qCom>4.0000</qCom><vUnCom>80.0000</vUnCom><vProd>320.00</vProd><xPed>998877</xPed><nItemPed>2</nItemPed></prod>' +
    "<imposto><ICMS><ICMS60><CST>60</CST><vBCSTRet>400.00</vBCSTRet><pST>18.0000</pST><vICMSSTRet>72.00</vICMSSTRet></ICMS60></ICMS></imposto></det>" +
    "<total><ICMSTot><vBC>2250.00</vBC><vICMS>405.00</vICMS><vProd>2820.00</vProd><vDesc>250.00</vDesc><vNF>2570.00</vNF></ICMSTot></total>" +
    "<infAdic><infCpl>Exemplo fictício de NF-e para demonstração.</infCpl></infAdic>" +
    "</infNFe></NFe></nfeProc>";

  function filho(el, nome) {
    if (!el) return null;
    for (var i = 0; i < el.children.length; i++) {
      if (el.children[i].localName === nome) return el.children[i];
    }
    return null;
  }

  function filhos(el, nome) {
    var out = [];
    if (!el) return out;
    for (var i = 0; i < el.children.length; i++) {
      if (el.children[i].localName === nome) out.push(el.children[i]);
    }
    return out;
  }

  function texto(el, nome) {
    var f = filho(el, nome);
    if (!f) return "";
    return U.decodificarEntidades(f.textContent);
  }

  function buscar(el, nome) {
    if (!el) return null;
    var todos = el.getElementsByTagName("*");
    for (var i = 0; i < todos.length; i++) {
      if (todos[i].localName === nome) return todos[i];
    }
    return null;
  }

  function extrairEndereco(el) {
    if (!el) return null;
    return {
      logradouro: texto(el, "xLgr"),
      numero: texto(el, "nro"),
      complemento: texto(el, "xCpl"),
      bairro: texto(el, "xBairro"),
      municipio: texto(el, "xMun"),
      uf: texto(el, "UF"),
      cep: texto(el, "CEP"),
      fone: texto(el, "fone")
    };
  }

  function parseXmlNFe(xmlTexto, ficticio) {
    var doc = new DOMParser().parseFromString(xmlTexto, "text/xml");
    if (doc.getElementsByTagName("parsererror").length) {
      throw new Error("XML inválido ou malformado.");
    }
    var inf = buscar(doc, "infNFe");
    if (!inf) {
      throw new Error("Não encontrei os dados da NF-e (infNFe) neste XML.");
    }

    var ide = filho(inf, "ide");
    var emit = filho(inf, "emit");
    var dest = filho(inf, "dest");
    var total = filho(inf, "total");
    var icmsTot = total ? filho(total, "ICMSTot") : null;
    var ibsCbsTot = total ? filho(total, "IBSCBSTot") : null;
    var gIbsTot = ibsCbsTot ? filho(ibsCbsTot, "gIBS") : null;
    var gIbsUfTot = gIbsTot ? filho(gIbsTot, "gIBSUF") : null;
    var gIbsMunTot = gIbsTot ? filho(gIbsTot, "gIBSMun") : null;
    var gCbsTot = ibsCbsTot ? filho(ibsCbsTot, "gCBS") : null;

    var infProt = buscar(doc, "infProt");
    var compra = filho(inf, "compra");
    var infAdic = filho(inf, "infAdic");
    var cobr = filho(inf, "cobr");
    var fat = cobr ? filho(cobr, "fat") : null;
    var pag = filho(inf, "pag");
    var transp = filho(inf, "transp");
    var transporta = transp ? filho(transp, "transporta") : null;

    var chave = (inf.getAttribute("Id") || "").replace(/^NFe/, "");
    var itens = [];

    for (var i = 0; i < inf.children.length; i++) {
      var det = inf.children[i];
      if (det.localName !== "det") continue;

      var prod = filho(det, "prod");
      var imposto = filho(det, "imposto");
      var icms = imposto ? filho(imposto, "ICMS") : null;
      var grupo = icms && icms.children.length ? icms.children[0] : null;

      var ipi = imposto ? filho(imposto, "IPI") : null;
      var ipiGrupo = ipi ? (filho(ipi, "IPITrib") || filho(ipi, "IPINT")) : null;

      var pis = imposto ? filho(imposto, "PIS") : null;
      var pisGrupo = pis && pis.children.length ? pis.children[0] : null;

      var cofins = imposto ? filho(imposto, "COFINS") : null;
      var cofinsGrupo = cofins && cofins.children.length ? cofins.children[0] : null;

      var ibscbs = imposto ? filho(imposto, "IBSCBS") : null;
      var gIbscbs = ibscbs ? filho(ibscbs, "gIBSCBS") : null;
      var gIbsUf = gIbscbs ? filho(gIbscbs, "gIBSUF") : null;
      var gIbsMun = gIbscbs ? filho(gIbscbs, "gIBSMun") : null;
      var gCbs = gIbscbs ? filho(gIbscbs, "gCBS") : null;

      itens.push({
        nItem: det.getAttribute("nItem") || String(itens.length + 1),
        codigo: texto(prod, "cProd"),
        descricao: texto(prod, "xProd"),
        ncm: texto(prod, "NCM"),
        cest: texto(prod, "CEST"),
        cfop: texto(prod, "CFOP"),
        unidade: texto(prod, "uCom"),
        qtd: U.num(texto(prod, "qCom")),
        vUn: U.num(texto(prod, "vUnCom")),
        vProd: U.num(texto(prod, "vProd")),
        vDesc: U.num(texto(prod, "vDesc")),
        vFrete: U.num(texto(prod, "vFrete")),
        vSeg: U.num(texto(prod, "vSeg")),
        vOutro: U.num(texto(prod, "vOutro")),
        xPed: texto(prod, "xPed"),
        nItemPed: texto(prod, "nItemPed"),
        infAdProd: texto(det, "infAdProd"),
        cst: grupo ? (texto(grupo, "CST") || texto(grupo, "CSOSN")) : "",
        vBC: grupo ? U.num(texto(grupo, "vBC")) : 0,
        pICMS: grupo ? U.num(texto(grupo, "pICMS")) : 0,
        vICMS: grupo ? U.num(texto(grupo, "vICMS")) : 0,
        vBCST: grupo ? U.num(texto(grupo, "vBCST") || texto(grupo, "vBCSTRet")) : 0,
        vICMSST: grupo ? U.num(texto(grupo, "vICMSST") || texto(grupo, "vICMSSTRet")) : 0,
        ipiCST: ipiGrupo ? texto(ipiGrupo, "CST") : "",
        vIPI: ipiGrupo ? U.num(texto(ipiGrupo, "vIPI")) : 0,
        pIPI: ipiGrupo ? U.num(texto(ipiGrupo, "pIPI")) : 0,
        pisCST: pisGrupo ? texto(pisGrupo, "CST") : "",
        vBCPIS: pisGrupo ? U.num(texto(pisGrupo, "vBC")) : 0,
        pPIS: pisGrupo ? U.num(texto(pisGrupo, "pPIS")) : 0,
        vPIS: pisGrupo ? U.num(texto(pisGrupo, "vPIS")) : 0,
        cofinsCST: cofinsGrupo ? texto(cofinsGrupo, "CST") : "",
        vBCCOFINS: cofinsGrupo ? U.num(texto(cofinsGrupo, "vBC")) : 0,
        pCOFINS: cofinsGrupo ? U.num(texto(cofinsGrupo, "pCOFINS")) : 0,
        vCOFINS: cofinsGrupo ? U.num(texto(cofinsGrupo, "vCOFINS")) : 0,
        vBCIBSCBS: gIbscbs ? U.num(texto(gIbscbs, "vBC")) : 0,
        pIBSUF: gIbsUf ? U.num(texto(gIbsUf, "pIBSUF")) : 0,
        vIBSUF: gIbsUf ? U.num(texto(gIbsUf, "vIBSUF")) : 0,
        pIBSMun: gIbsMun ? U.num(texto(gIbsMun, "pIBSMun")) : 0,
        vIBSMun: gIbsMun ? U.num(texto(gIbsMun, "vIBSMun")) : 0,
        vIBS: gIbscbs ? U.num(texto(gIbscbs, "vIBS")) : 0,
        pCBS: gCbs ? U.num(texto(gCbs, "pCBS")) : 0,
        vCBS: gCbs ? U.num(texto(gCbs, "vCBS")) : 0,
        vTotTrib: imposto ? U.num(texto(imposto, "vTotTrib")) : 0
      });
    }

    if (!itens.length) {
      throw new Error("Nenhum item encontrado na nota.");
    }

    var duplicatas = cobr
      ? filhos(cobr, "dup").map(function (d) {
          return {
            numero: texto(d, "nDup"),
            vencimento: U.formatarDataBR(texto(d, "dVenc")),
            valor: U.num(texto(d, "vDup"))
          };
        })
      : [];

    var pagamentos = pag
      ? filhos(pag, "detPag").map(function (p) {
          return {
            tipo: texto(p, "tPag"),
            valor: U.num(texto(p, "vPag"))
          };
        })
      : [];

    var volumes = transp
      ? filhos(transp, "vol").map(function (v) {
          return {
            qtd: texto(v, "qVol"),
            especie: texto(v, "esp"),
            marca: texto(v, "marca"),
            numeracao: texto(v, "nVol"),
            pesoB: U.num(texto(v, "pesoB")),
            pesoL: U.num(texto(v, "pesoL"))
          };
        })
      : [];

    var obsExtras = [];
    if (infAdic) {
      filhos(infAdic, "obsCont").concat(filhos(infAdic, "obsFisco")).forEach(function (o) {
        var campo = o.getAttribute("xCampo") || "";
        var val = texto(o, "xTexto");
        if (campo || val) obsExtras.push((campo ? campo + ": " : "") + val);
      });
    }

    return {
      origem: "xml",
      ficticio: !!ficticio,
      numero: texto(ide, "nNF"),
      serie: texto(ide, "serie"),
      modelo: texto(ide, "mod"),
      natOp: texto(ide, "natOp"),
      tpNF: texto(ide, "tpNF"),
      emissao: U.formatarDataBR(texto(ide, "dhEmi") || texto(ide, "dEmi")),
      dhSaiEnt: U.formatarDataBR(texto(ide, "dhSaiEnt") || texto(ide, "dSaiEnt")),
      horaSai: (texto(ide, "dhSaiEnt") || texto(ide, "dhEmi") || "").slice(11, 19),
      chave: chave,
      protocolo: infProt ? texto(infProt, "nProt") : "",
      cStat: infProt ? texto(infProt, "cStat") : "",
      dhProtocolo: infProt ? U.formatarDataBR(texto(infProt, "dhRecbto")) + " " + texto(infProt, "dhRecbto").slice(11, 19) : "",
      emitente: texto(emit, "xNome"),
      emitFantasia: texto(emit, "xFant"),
      emitDoc: texto(emit, "CNPJ") || texto(emit, "CPF"),
      emitIE: texto(emit, "IE"),
      emitCRT: texto(emit, "CRT"),
      emitEnder: extrairEndereco(filho(emit, "enderEmit")),
      cliente: texto(dest, "xNome"),
      clienteDoc: texto(dest, "CNPJ") || texto(dest, "CPF"),
      clienteEhPF: !!texto(dest, "CPF") && !texto(dest, "CNPJ"),
      clienteIndIE: texto(dest, "indIEDest"),
      clienteIE: texto(dest, "IE"),
      clienteEnder: extrairEndereco(filho(dest, "enderDest")),
      pedidoGeral: compra ? texto(compra, "xPed") : "",
      contratoCompra: compra ? texto(compra, "xCont") : "",
      totais: {
        vBC: icmsTot ? U.num(texto(icmsTot, "vBC")) : 0,
        vICMS: icmsTot ? U.num(texto(icmsTot, "vICMS")) : 0,
        vBCST: icmsTot ? U.num(texto(icmsTot, "vBCST")) : 0,
        vST: icmsTot ? U.num(texto(icmsTot, "vST")) : 0,
        vProd: icmsTot ? U.num(texto(icmsTot, "vProd")) : 0,
        vFrete: icmsTot ? U.num(texto(icmsTot, "vFrete")) : 0,
        vSeg: icmsTot ? U.num(texto(icmsTot, "vSeg")) : 0,
        vDesc: icmsTot ? U.num(texto(icmsTot, "vDesc")) : 0,
        vOutro: icmsTot ? U.num(texto(icmsTot, "vOutro")) : 0,
        vIPI: icmsTot ? U.num(texto(icmsTot, "vIPI")) : 0,
        vPIS: icmsTot ? U.num(texto(icmsTot, "vPIS")) : 0,
        vCOFINS: icmsTot ? U.num(texto(icmsTot, "vCOFINS")) : 0,
        vNF: icmsTot ? U.num(texto(icmsTot, "vNF")) : 0,
        vTotTrib: icmsTot ? U.num(texto(icmsTot, "vTotTrib")) : 0,
        vBCIBSCBS: ibsCbsTot ? U.num(texto(ibsCbsTot, "vBCIBSCBS")) : 0,
        vIBSUF: gIbsUfTot ? U.num(texto(gIbsUfTot, "vIBSUF")) : 0,
        vIBSMun: gIbsMunTot ? U.num(texto(gIbsMunTot, "vIBSMun")) : 0,
        vIBS: gIbsTot ? U.num(texto(gIbsTot, "vIBS")) : 0,
        vCBS: gCbsTot ? U.num(texto(gCbsTot, "vCBS")) : 0
      },
      fatura: fat
        ? {
            numero: texto(fat, "nFat"),
            vOrig: U.num(texto(fat, "vOrig")),
            vDesc: U.num(texto(fat, "vDesc")),
            vLiq: U.num(texto(fat, "vLiq"))
          }
        : null,
      duplicatas: duplicatas,
      pagamentos: pagamentos,
      transporte: {
        modFrete: transp ? texto(transp, "modFrete") : "",
        nome: transporta ? texto(transporta, "xNome") : "",
        doc: transporta ? (texto(transporta, "CNPJ") || texto(transporta, "CPF")) : "",
        ie: transporta ? texto(transporta, "IE") : "",
        ender: transporta ? texto(transporta, "xEnder") : "",
        municipio: transporta ? texto(transporta, "xMun") : "",
        uf: transporta ? texto(transporta, "UF") : "",
        volumes: volumes
      },
      infCpl: infAdic ? texto(infAdic, "infCpl") : "",
      infAdFisco: infAdic ? texto(infAdic, "infAdFisco") : "",
      obsExtras: obsExtras,
      itens: itens
    };
  }

  global.XmlNFeParser = {
    parse: parseXmlNFe,
    EXEMPLO_XML: EXEMPLO_XML
  };
})(window);
