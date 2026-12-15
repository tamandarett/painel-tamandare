"use strict";

(function (global) {
  var U = global.EspelhoUtils;

  function fmtNumNF(n) {
    var d = String(n || "").replace(/\D/g, "");
    if (!d) return "—";
    return d.padStart(9, "0").replace(/^(\d{3})(\d{3})(\d{3})$/, "$1.$2.$3");
  }

  function fmtCep(cep) {
    var d = String(cep || "").replace(/\D/g, "");
    if (d.length === 8) return d.replace(/^(\d{5})(\d{3})$/, "$1-$2");
    return cep || "";
  }

  function fmtEnderLinha(e) {
    if (!e) return "";
    return [e.logradouro, e.numero, e.complemento].filter(Boolean).join(", ");
  }

  function cell(label, valor, isNum) {
    return (
      '<div class="danfe-cell">' +
        '<span class="danfe-lbl">' + U.esc(label) + "</span>" +
        '<span class="danfe-val' + (isNum ? " num" : "") + '">' + U.esc(valor || "—") + "</span>" +
      "</div>"
    );
  }

  function descModFrete(mod) {
    var mapa = {
      "0": "0-Contratação do Frete por conta do Remetente (CIF)",
      "1": "1-Contratação do Frete por conta do Destinatário (FOB)",
      "2": "2-Contratação do Frete por conta de Terceiros",
      "3": "3-Transporte Próprio por conta do Remetente",
      "4": "4-Transporte Próprio por conta do Destinatário",
      "9": "9-Sem Ocorrência de Transporte"
    };
    return mapa[String(mod)] || mod || "—";
  }

  function descCRT(crt) {
    var mapa = {
      "1": "1 - Simples Nacional",
      "2": "2 - Simples Nacional (excesso sublimite)",
      "3": "3 - Regime Normal"
    };
    return mapa[String(crt)] || crt || "—";
  }

  function renderizarDanfe(nota) {
    var t = nota.totais || {};
    var ee = nota.emitEnder || {};
    var de = nota.clienteEnder || {};
    var ehTamandare = /MARQUI|TAMANDARE/i.test(nota.emitente || "");
    var numNF = fmtNumNF(nota.numero);
    var serie = nota.serie || "1";

    var faturaHtml = "";
    if ((nota.fatura && nota.fatura.numero) || (nota.duplicatas && nota.duplicatas.length)) {
      var dupTxt = (nota.duplicatas || [])
        .map(function (d) {
          return "Dup. " + d.numero + " · Venc. " + d.vencimento + " · " + U.brl(d.valor);
        })
        .join("   |   ");
      faturaHtml =
        '<div class="danfe-secao-titulo">Fatura / Duplicatas</div>' +
        '<div class="danfe-grid">' +
          '<div class="danfe-row" style="grid-template-columns: 1fr;">' +
            cell(
              nota.fatura && nota.fatura.numero ? "Fatura nº " + nota.fatura.numero + " (Líq. " + U.brl(nota.fatura.vLiq) + ")" : "Duplicatas",
              dupTxt || "—"
            ) +
          "</div>" +
        "</div>";
    }

    var ibsCbsTotHtml = "";
    if (t.vBCIBSCBS > 0 || t.vIBS > 0 || t.vCBS > 0) {
      ibsCbsTotHtml =
        '<div class="danfe-secao-titulo">Total do IBS / CBS</div>' +
        '<div class="danfe-grid">' +
          '<div class="danfe-row" style="grid-template-columns: repeat(5, 1fr);">' +
            cell("Base IBS / CBS", U.brl(t.vBCIBSCBS), true) +
            cell("Valor da CBS", U.brl(t.vCBS), true) +
            cell("Valor do IBS UF", U.brl(t.vIBSUF), true) +
            cell("Valor do IBS Mun.", U.brl(t.vIBSMun), true) +
            cell("Total IBS", U.brl(t.vIBS), true) +
          "</div>" +
        "</div>";
    }

    var transp = nota.transporte || {};
    var vol = (transp.volumes && transp.volumes[0]) || {};

    var linhasItens = nota.itens
      .map(function (it) {
        var pedidoHtml = it.xPed
          ? '<span class="danfe-badge-pedido">' + U.esc(it.xPed) + (it.nItemPed ? " / Item " + U.esc(it.nItemPed) : "") + "</span>"
          : "—";

        var tributosExtras = [];
        if (it.vIPI > 0 || it.ipiCST) {
          tributosExtras.push("IPI (" + (it.ipiCST || "—") + "): " + U.brl(it.vIPI));
        }
        if (it.vPIS > 0 || it.pisCST) {
          tributosExtras.push("PIS (" + (it.pisCST || "—") + " · " + U.qtdFmt(it.pPIS) + "%): " + U.brl(it.vPIS));
        }
        if (it.vCOFINS > 0 || it.cofinsCST) {
          tributosExtras.push("COFINS (" + (it.cofinsCST || "—") + " · " + U.qtdFmt(it.pCOFINS) + "%): " + U.brl(it.vCOFINS));
        }
        if (it.vIBS > 0 || it.vCBS > 0) {
          tributosExtras.push("IBS: " + U.brl(it.vIBS) + " · CBS: " + U.brl(it.vCBS));
        }

        return (
          "<tr>" +
            "<td>" + U.esc(it.codigo) + "</td>" +
            "<td><strong>" + U.esc(it.descricao) + "</strong>" +
              (tributosExtras.length ? "<br><span class='item-sub'>" + U.esc(tributosExtras.join("  |  ")) + "</span>" : "") +
              (it.infAdProd ? "<br><span class='item-sub'>Obs. item: " + U.esc(it.infAdProd) + "</span>" : "") +
            "</td>" +
            "<td>" + pedidoHtml + "</td>" +
            "<td>" + U.esc(it.ncm || "—") + "</td>" +
            "<td>" + U.esc(it.cst || "—") + " / " + U.esc(it.cfop || "—") + "</td>" +
            '<td class="num">' + U.qtdFmt(it.qtd) + " " + U.esc(it.unidade) + "</td>" +
            '<td class="num">' + U.brl(it.vUn) + "</td>" +
            '<td class="num">' + U.brl(it.vProd) + "</td>" +
            '<td class="num">' + U.brl(it.vDesc) + "</td>" +
            '<td class="num">' + U.brl(it.vBC) + "</td>" +
            '<td class="num">' + U.brl(it.vICMS) + "</td>" +
            '<td class="num">' + (it.pICMS ? U.qtdFmt(it.pICMS) + "%" : "—") + "</td>" +
          "</tr>"
        );
      })
      .join("");

    var obsPartes = [];
    if (nota.pedidoGeral) obsPartes.push("PEDIDO (compra/xPed): " + nota.pedidoGeral);
    if (nota.contratoCompra) obsPartes.push("CONTRATO: " + nota.contratoCompra);
    if (nota.infCpl) obsPartes.push("INFORMAÇÕES COMPLEMENTARES:\n" + nota.infCpl);
    if (nota.infAdFisco) obsPartes.push("INFORMAÇÕES AO FISCO:\n" + nota.infAdFisco);
    if (nota.obsExtras && nota.obsExtras.length) obsPartes.push("OBSERVAÇÕES:\n" + nota.obsExtras.join("\n"));

    return (
      '<div class="danfe-doc">' +
        '<div class="danfe-canhoto">' +
          '<div class="danfe-canhoto-esq">' +
            '<div class="danfe-canhoto-msg">RECEBEMOS DE <strong>' + U.esc(nota.emitente) + "</strong> OS PRODUTOS/SERVIÇOS CONSTANTES DA NOTA FISCAL ELETRÔNICA INDICADA AO LADO.</div>" +
            '<div class="danfe-canhoto-campos"><div>DATA DE RECEBIMENTO</div><div>IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR</div></div>' +
          "</div>" +
          '<div class="danfe-canhoto-nfe"><strong>NF-e</strong><span>Nº ' + U.esc(numNF) + "</span><span>SÉRIE " + U.esc(serie) + "</span></div>" +
        "</div>" +

        '<div class="danfe-tracejado"></div>' +

        '<div class="danfe-cabecalho">' +
          '<div class="danfe-emit">' +
            (ehTamandare ? '<img src="assets/img/logo.png" alt="Logo" class="danfe-emit-logo">' : "") +
            '<div class="danfe-emit-info">' +
              "<strong>" + U.esc(nota.emitente) + "</strong>" +
              U.esc(fmtEnderLinha(ee)) +
              (ee.bairro ? "<br>" + U.esc(ee.bairro) + " - " + U.esc(ee.municipio) + "/" + U.esc(ee.uf) : "") +
              (ee.cep ? " · CEP " + U.esc(fmtCep(ee.cep)) : "") +
              (ee.fone ? "<br>Fone: " + U.esc(ee.fone) : "") +
            "</div>" +
          "</div>" +
          '<div class="danfe-titulo">' +
            "<h2>DANFE</h2>" +
            "<div>Documento Auxiliar da Nota Fiscal Eletrônica</div>" +
            '<div class="danfe-tpnf">' + (nota.tpNF === "0" ? "0 - ENTRADA" : "1 - SAÍDA") + "</div>" +
            "<div><strong>Nº " + U.esc(numNF) + "</strong> · SÉRIE " + U.esc(serie) + "</div>" +
          "</div>" +
          '<div class="danfe-chave-box">' +
            '<span class="danfe-lbl">Chave de Acesso</span>' +
            '<span class="danfe-chave-val">' + U.esc(U.formatarChave(nota.chave)) + "</span>" +
            '<span class="danfe-lbl">Protocolo de Autorização de Uso</span>' +
            '<span class="danfe-val">' + U.esc((nota.protocolo || "—") + (nota.dhProtocolo ? " - " + nota.dhProtocolo : "")) + "</span>" +
          "</div>" +
        "</div>" +

        '<div class="danfe-grid" style="border-top:0;">' +
          '<div class="danfe-row" style="grid-template-columns: 2fr 1fr 1fr 1fr;">' +
            cell("Natureza da Operação", nota.natOp) +
            cell("Inscrição Estadual", nota.emitIE) +
            cell("CNPJ / CPF", U.formatarDoc(nota.emitDoc)) +
            cell("Regime / Pedido Compra", (nota.emitCRT ? descCRT(nota.emitCRT) : "") + (nota.pedidoGeral ? " · Ped. " + nota.pedidoGeral : "")) +
          "</div>" +
        "</div>" +

        '<div class="danfe-secao-titulo">Destinatário / Remetente</div>' +
        '<div class="danfe-grid">' +
          '<div class="danfe-row" style="grid-template-columns: 2fr 1fr 0.8fr;">' +
            cell("Nome / Razão Social", nota.cliente) +
            cell("CNPJ / CPF", U.formatarDoc(nota.clienteDoc)) +
            cell("Data de Emissão", nota.emissao) +
          "</div>" +
          '<div class="danfe-row" style="grid-template-columns: 1.8fr 1fr 0.7fr 0.8fr;">' +
            cell("Endereço", fmtEnderLinha(de)) +
            cell("Bairro / Distrito", de.bairro) +
            cell("CEP", fmtCep(de.cep)) +
            cell("Data Saída / Entrada", nota.dhSaiEnt || nota.emissao) +
          "</div>" +
          '<div class="danfe-row" style="grid-template-columns: 1.4fr 0.9fr 0.4fr 0.9fr 0.8fr;">' +
            cell("Município", de.municipio) +
            cell("Fone / Fax", de.fone) +
            cell("UF", de.uf) +
            cell("Inscrição Estadual", nota.clienteIE || "ISENTO / NÃO CONTRIB.") +
            cell("Hora de Saída", nota.horaSai) +
          "</div>" +
        "</div>" +

        faturaHtml +

        '<div class="danfe-secao-titulo">Cálculo do Imposto</div>' +
        '<div class="danfe-grid">' +
          '<div class="danfe-row" style="grid-template-columns: repeat(5, 1fr);">' +
            cell("Base de Cálculo do ICMS", U.brl(t.vBC), true) +
            cell("Valor do ICMS", U.brl(t.vICMS), true) +
            cell("Base de Cálculo ICMS ST", U.brl(t.vBCST), true) +
            cell("Valor do ICMS ST", U.brl(t.vST), true) +
            cell("Valor Total dos Produtos", U.brl(t.vProd), true) +
          "</div>" +
          '<div class="danfe-row" style="grid-template-columns: repeat(7, 1fr);">' +
            cell("Valor do Frete", U.brl(t.vFrete), true) +
            cell("Valor do Seguro", U.brl(t.vSeg), true) +
            cell("Desconto", U.brl(t.vDesc), true) +
            cell("Outras Despesas", U.brl(t.vOutro), true) +
            cell("Valor do IPI", U.brl(t.vIPI), true) +
            cell("Valor do PIS / COFINS", U.brl(t.vPIS) + " / " + U.brl(t.vCOFINS), true) +
            cell("Valor Total da Nota", U.brl(t.vNF), true) +
          "</div>" +
        "</div>" +

        ibsCbsTotHtml +

        '<div class="danfe-secao-titulo">Transportador / Volumes Transportados</div>' +
        '<div class="danfe-grid">' +
          '<div class="danfe-row" style="grid-template-columns: 1.5fr 1.6fr 0.9fr 0.9fr;">' +
            cell("Razão Social", transp.nome) +
            cell("Frete por Conta", descModFrete(transp.modFrete)) +
            cell("CNPJ / CPF", U.formatarDoc(transp.doc)) +
            cell("Município / UF", [transp.municipio, transp.uf].filter(Boolean).join(" / ")) +
          "</div>" +
          (vol.qtd || vol.pesoB || vol.pesoL
            ? '<div class="danfe-row" style="grid-template-columns: repeat(5, 1fr);">' +
                cell("Quantidade", vol.qtd) +
                cell("Espécie", vol.especie) +
                cell("Marca", vol.marca) +
                cell("Peso Bruto", vol.pesoB ? U.qtdFmt(vol.pesoB) + " kg" : "—", true) +
                cell("Peso Líquido", vol.pesoL ? U.qtdFmt(vol.pesoL) + " kg" : "—", true) +
              "</div>"
            : "") +
        "</div>" +

        '<div class="danfe-secao-titulo">Dados dos Produtos / Serviços (com Pedido do Cliente e Tributos)</div>' +
        '<div class="tabela-scroll">' +
          '<table class="danfe-tabela">' +
            "<thead><tr>" +
              "<th>Cód.</th><th>Descrição / Tributos (IPI, PIS, COFINS, IBS/CBS)</th><th>Pedido (xPed)</th>" +
              "<th>NCM</th><th>CST / CFOP</th><th class='num'>Qtd / Un</th><th class='num'>Vlr Unit</th>" +
              "<th class='num'>Vlr Total</th><th class='num'>Desc.</th><th class='num'>BC ICMS</th>" +
              "<th class='num'>Vlr ICMS</th><th class='num'>Alíq.</th>" +
            "</tr></thead>" +
            "<tbody>" + linhasItens + "</tbody>" +
          "</table>" +
        "</div>" +

        '<div class="danfe-secao-titulo">Dados Adicionais / Observações</div>' +
        '<div class="danfe-obs-box">' + U.esc(obsPartes.length ? obsPartes.join("\n\n") : "Sem informações complementares no XML.") + "</div>" +
      "</div>"
    );
  }

  global.DanfeViewer = {
    renderizar: renderizarDanfe
  };
})(window);
