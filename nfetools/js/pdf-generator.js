"use strict";

(function (global) {
  var U = global.EspelhoUtils;

  function imagemParaDataUrl(seletor) {
    try {
      var img = document.querySelector(seletor);
      if (!img || !img.complete || !img.naturalWidth) return null;
      var canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      var ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return {
        dataUrl: canvas.toDataURL("image/png"),
        ratio: img.naturalWidth / img.naturalHeight
      };
    } catch (e) {
      return null;
    }
  }

  function canvasParaDataUrl(id) {
    try {
      var c = document.getElementById(id);
      return c ? c.toDataURL("image/png") : null;
    } catch (e) {
      return null;
    }
  }

  function gerarPdfEspelho(nota, sel, ehDevolucaoTotal) {
    if (!global.jspdf || !global.jspdf.jsPDF) {
      throw new Error("Biblioteca de geração de PDF (jsPDF) não carregada.");
    }

    var jsPDF = global.jspdf.jsPDF;
    var doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    var pageW = doc.internal.pageSize.getWidth(); // 210
    var pageH = doc.internal.pageSize.getHeight(); // 297
    var margin = 10;
    var contentW = pageW - margin * 2;
    var y = 10;

    var compacto = sel.length > 10;
    var fontItem = compacto ? 6.5 : 7.5;
    var padItem = compacto ? 1.1 : 1.5;

    // Quebra de página manual: as seções desenhadas com doc.text não paginam
    // sozinhas; sem isto, uma seção pode cair fora da página e sumir do PDF.
    function garantirEspaco(alturaNecessaria) {
      if (y + alturaNecessaria > pageH - margin) {
        doc.addPage();
        y = margin;
      }
    }

    // 1. Cabeçalho institucional com Logo (Base64 embutido, funciona offline e em file://)
    var logoDataUrl = global.TAMANDARE_LOGO_DATA_URL;
    var textoX = margin;
    var logoH = 10;
    if (logoDataUrl) {
      var props = doc.getImageProperties(logoDataUrl);
      var ratio = props.width && props.height ? props.width / props.height : 3;
      var logoW = logoH * ratio;
      doc.addImage(logoDataUrl, "PNG", margin, y, logoW, logoH);
      textoX = margin + logoW + 4;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13.5);
    doc.setTextColor(45, 55, 72);
    doc.text("Espelho para Nota Fiscal de Devolução", textoX, y + 6.5);

    y += 12;
    doc.setDrawColor(211, 47, 47);
    doc.setLineWidth(0.6);
    doc.line(margin, y, pageW - margin, y);
    y += 3;

    // 2. Aviso de orientação (não fiscal)
    var avisoTxt =
      "ESPELHO DE ORIENTAÇÃO — NÃO É DOCUMENTO FISCAL. Utilize os dados abaixo apenas como referência para emissão da sua NF-e de devolução. Os valores estão sujeitos à conferência pelo emitente e pela nossa equipe fiscal.";
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    var avisoLinhas = doc.splitTextToSize(avisoTxt, contentW - 6);
    var avisoH = avisoLinhas.length * 3.3 + 3.5;
    doc.setFillColor(255, 245, 245);
    doc.setDrawColor(254, 178, 178);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, y, contentW, avisoH, 1.5, 1.5, "FD");
    doc.setTextColor(155, 44, 44);
    doc.text(avisoLinhas, margin + 3, y + 4);
    y += avisoH + 3;

    // 3. Metadados da nota
    doc.setTextColor(45, 55, 72);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    var metaLinhas = [
      "Referente à NF-e nº " + (nota.numero || "—") + (nota.emissao ? "  |  Emissão: " + nota.emissao : ""),
      nota.chave ? "Chave de acesso: " + U.formatarChave(nota.chave) : "",
      "Quem devolve (emitente da devolução): " + (nota.cliente || "—") + (nota.clienteDoc ? "  |  CNPJ/CPF: " + U.formatarDoc(nota.clienteDoc) : ""),
      "Destinatário da devolução: " + (nota.emitente || "—") + (nota.emitDoc ? "  |  CNPJ/CPF: " + U.formatarDoc(nota.emitDoc) : "")
    ].filter(Boolean);

    metaLinhas.forEach(function (linha) {
      var quebrada = doc.splitTextToSize(linha, contentW);
      doc.text(quebrada, margin, y + 2.5);
      y += quebrada.length * 3.6;
    });
    y += 2;

    // 4. Tabela de itens e valores
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(183, 28, 28);
    doc.text("Itens e valores (espelho da nota original, proporcional à quantidade devolvida)", margin, y + 2);
    y += 3.5;

    var tot = { vProd: 0, vDesc: 0, vFrete: 0, vSeg: 0, vOutro: 0, vIPI: 0, vBC: 0, vICMS: 0, vBCST: 0, vICMSST: 0, vIBS: 0, vCBS: 0 };
    var bodyItens = sel.map(function (s) {
      tot.vProd += s.calc.vProd;
      tot.vDesc += s.calc.vDesc;
      tot.vFrete += s.calc.vFrete || 0;
      tot.vSeg += s.calc.vSeg || 0;
      tot.vOutro += s.calc.vOutro || 0;
      tot.vIPI += s.calc.vIPI || 0;
      tot.vBC += s.calc.vBC;
      tot.vICMS += s.calc.vICMS;
      tot.vBCST += s.calc.vBCST || 0;
      tot.vICMSST += s.calc.vICMSST;
      tot.vIBS += s.calc.vIBS;
      tot.vCBS += s.calc.vCBS;

      return [
        s.item.codigo || "—",
        (s.item.descricao || "") + "\nNCM " + (s.item.ncm || "—") + " · CFOP " + (s.item.cfop || "—") + " · CST " + (s.item.cst || "—"),
        U.qtdFmt(s.calc.qtd) + " " + (s.item.unidade || ""),
        U.brl(s.item.vUn),
        U.brl(s.calc.vProd),
        U.brl(s.calc.vDesc),
        U.brl(s.calc.vBC),
        s.item.pICMS ? U.qtdFmt(s.item.pICMS) + "%" : "—",
        U.brl(s.calc.vICMS)
      ];
    });

    doc.autoTable({
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Cód.", "Descrição", "Qtd.", "Vlr. Unit.", "Valor", "Desconto", "Base ICMS", "Alíq.", "ICMS"]],
      body: bodyItens,
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: fontItem,
        cellPadding: padItem,
        textColor: [45, 55, 72],
        lineColor: [226, 232, 240],
        lineWidth: 0.2
      },
      headStyles: {
        fillColor: [237, 242, 247],
        textColor: [45, 55, 72],
        fontStyle: "bold"
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles: {
        0: { cellWidth: 14 },
        1: { cellWidth: "auto" },
        2: { halign: "right", cellWidth: 17 },
        3: { halign: "right", cellWidth: 19 },
        4: { halign: "right", cellWidth: 19 },
        5: { halign: "right", cellWidth: 18 },
        6: { halign: "right", cellWidth: 19 },
        7: { halign: "right", cellWidth: 12 },
        8: { halign: "right", cellWidth: 18 }
      }
    });

    y = doc.lastAutoTable.finalY + 3;

    // 5. Resumo de totais
    var vTotal = U.r2(tot.vProd - tot.vDesc + tot.vFrete + tot.vSeg + tot.vOutro + tot.vIPI + tot.vICMSST);
    var totaisLinhas = [
      "Total dos produtos: " + U.brl(U.r2(tot.vProd)) + "   |   Desconto: " + U.brl(U.r2(tot.vDesc)) + "   |   Valor total da devolução: " + U.brl(vTotal),
      "Base de cálculo do ICMS: " + U.brl(U.r2(tot.vBC)) + "   |   Valor do ICMS: " + U.brl(U.r2(tot.vICMS))
    ];
    var extrasTotais = [];
    if (U.r2(tot.vFrete) > 0) extrasTotais.push("Frete: " + U.brl(U.r2(tot.vFrete)));
    if (U.r2(tot.vSeg) > 0) extrasTotais.push("Seguro: " + U.brl(U.r2(tot.vSeg)));
    if (U.r2(tot.vOutro) > 0) extrasTotais.push("Outras despesas: " + U.brl(U.r2(tot.vOutro)));
    if (U.r2(tot.vIPI) > 0) extrasTotais.push("IPI: " + U.brl(U.r2(tot.vIPI)));
    if (extrasTotais.length) {
      totaisLinhas.splice(1, 0, extrasTotais.join("   |   "));
    }
    if (U.r2(tot.vICMSST) > 0) {
      totaisLinhas.push(
        "ICMS-ST retido anteriormente: " + U.brl(U.r2(tot.vICMSST)) +
          (U.r2(tot.vBCST) > 0 ? "   |   Base de cálculo do ICMS-ST: " + U.brl(U.r2(tot.vBCST)) : "")
      );
    }
    if (U.r2(tot.vIBS) > 0 || U.r2(tot.vCBS) > 0) {
      totaisLinhas.push("IBS / CBS proporcional: IBS " + U.brl(U.r2(tot.vIBS)) + "   |   CBS " + U.brl(U.r2(tot.vCBS)));
    }

    var totH = totaisLinhas.length * 3.8 + 3;
    garantirEspaco(totH + 3.5);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentW, totH, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(45, 55, 72);
    totaisLinhas.forEach(function (l, i) {
      doc.text(l, pageW - margin - 3, y + 4 + i * 3.8, { align: "right" });
    });
    y += totH + 3.5;

    // 6. Dados Adicionais
    var tipo = ehDevolucaoTotal ? "total" : "parcial";
    var dadosAdic =
      "Devolução " + tipo + " referente à NF-e nº " + (nota.numero || "—") +
      (nota.emissao ? ", emitida em " + nota.emissao : "") +
      (nota.chave ? ", chave de acesso " + nota.chave : "") + ".";

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    var dadosLinhas = doc.splitTextToSize(dadosAdic, contentW - 6);
    var dadosH = dadosLinhas.length * 3.4 + 3;
    garantirEspaco(3.5 + dadosH + 3.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(183, 28, 28);
    doc.text("Dados Adicionais (informações complementares para a NF-e)", margin, y + 2);
    y += 3.5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentW, dadosH, 1.5, 1.5, "FD");
    doc.setTextColor(45, 55, 72);
    doc.text(dadosLinhas, margin + 3, y + 3.8);
    y += dadosH + 3.5;

    // 7. Como emitir conforme o seu caso
    var inter = U.ehInterestadual(nota);
    var p = inter ? "6" : "5";
    var regras = [
      "• Contribuinte do ICMS: emita a devolução como espelho da nota original, destacando o ICMS (no total e em cada produto CST 000) com a mesma base e alíquota dos itens acima (proporcional na devolução parcial).",
      "• Construtora não contribuinte: emita espelhando os elementos da nota original, mas sem destacar o ICMS. CFOP " + p + ".210 se a obra é para terceiros; " + p + ".949 se é obra própria. Se a construtora tiver atividade sujeita ao ICMS (contribuinte), devolve destacando o ICMS como no item acima.",
      "• Simples Nacional: na devolução por NF-e (modelo 55), destaque a base de cálculo e o ICMS nos campos próprios utilizando o CSOSN 900 (Resolução CGSN nº 140/2018, art. 59, § 9º).",
      "• MEI (Estado de SP) ou cliente sem inscrição estadual: você não emite a nota — a Tamandaré Tintas emite a nota de entrada. Fale com a loja."
    ];
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    var regrasLinhas = regras.map(function (r) {
      return doc.splitTextToSize(r, contentW);
    });
    var regrasH = regrasLinhas.reduce(function (acc, rl) {
      return acc + rl.length * 3.1 + 0.6;
    }, 0);
    garantirEspaco(4 + regrasH + 1.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(183, 28, 28);
    doc.text("Como emitir conforme o seu caso", margin, y + 2);
    y += 4;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(45, 55, 72);
    regrasLinhas.forEach(function (rl) {
      doc.text(rl, margin, y + 1.5);
      y += rl.length * 3.1 + 0.6;
    });
    y += 1.5;

    // 8. Tabela de CFOP
    garantirEspaco(32);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(183, 28, 28);
    doc.text("CFOP da devolução (conforme o CFOP/CST da venda e o motivo da compra)", margin, y + 2);
    y += 3.5;

    doc.autoTable({
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Venda", "Uso e consumo", "Industrialização", "Comercialização"]],
      body: [
        [p + ".102 / CST 000", p + ".556", p + ".201", p + ".202"],
        inter
          ? ["6.403 ou 6.404 / CST 010", "6.413", "6.410", "6.411"]
          : ["5.405 / CST 060", "5.413", "5.410", "5.411"],
        ["Construtora", { content: p + ".210 (obra para terceiros)  ·  " + p + ".949 (obra própria)", colSpan: 3 }]
      ],
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 7,
        cellPadding: 1.2,
        textColor: [45, 55, 72],
        lineColor: [226, 232, 240],
        lineWidth: 0.2
      },
      headStyles: {
        fillColor: [237, 242, 247],
        textColor: [45, 55, 72],
        fontStyle: "bold"
      }
    });

    y = doc.lastAutoTable.finalY + 3.5;

    if (inter && U.r2(tot.vICMSST) > 0) {
      var notaST = doc.splitTextToSize(
        "Devolução interestadual com ICMS-ST: o tratamento do ICMS-ST pode variar conforme o acordo entre os estados. Confirme com seu contador antes de emitir.",
        contentW
      );
      garantirEspaco(notaST.length * 3.1 + 3.5);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.2);
      doc.setTextColor(116, 66, 16);
      doc.text(notaST, margin, y + 1.5);
      y += notaST.length * 3.1 + 3.5;
      doc.setTextColor(45, 55, 72);
    }

    // 9. Embasamento legal + QR Code único
    garantirEspaco(3.5 + 18 + 3.5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(183, 28, 28);
    doc.text("Embasamento legal (aponte a câmera ou clique)", margin, y + 2);
    y += 3.5;

    var urlEmb = "embasamento.html";
    try {
      urlEmb = new URL("embasamento.html", global.location.href).href;
    } catch (e) {}

    var qrSize = 18;
    var qrDataUrl = canvasParaDataUrl("qrEmbasamento");
    if (qrDataUrl) {
      doc.addImage(qrDataUrl, "PNG", margin, y, qrSize, qrSize);
    }

    var infoX = qrDataUrl ? margin + qrSize + 4 : margin;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(45, 55, 72);
    doc.text("Consulte a fundamentação legal completa", infoX, y + 4);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(113, 128, 150);
    doc.text(
      "Acesse as normas da SEFAZ-SP e legislação aplicável (Regra Geral, Simples Nacional, Construtoras e MEI/SP):",
      infoX,
      y + 8.5,
      { maxWidth: contentW - (infoX - margin) }
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(183, 28, 28);
    doc.textWithLink("Abrir página de embasamento legal", infoX, y + 15.5, { url: urlEmb });

    // 10. Rodapé legal fixo no fim da página
    var rodapeTxt =
      "Aviso importante: Este espelho foi gerado automaticamente por sistema auxiliar e pode conter eventuais imprecisões de leitura ou cálculo. A conferência final dos valores, tributos e CFOP é de responsabilidade do emitente da nota de devolução. A Tamandaré Tintas reserva-se o direito de recusar notas fiscais emitidas em desacordo com a legislação vigente ou com a nota fiscal original, bem como de solicitar correção ou nova emissão quando necessário.";
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    var rodapeLinhas = doc.splitTextToSize(rodapeTxt, contentW);
    var rodapeH = rodapeLinhas.length * 2.8;
    if (y + qrSize + 10 + rodapeH > pageH - margin) {
      doc.addPage();
      y = margin;
    }
    var rodapeY = Math.max(y + qrSize + 10, pageH - margin - rodapeH);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(margin, rodapeY - 2, pageW - margin, rodapeY - 2);
    doc.setTextColor(113, 128, 150);
    doc.text(rodapeLinhas, margin, rodapeY + 0.5);

    var numeroLimpo = String(nota.numero || "sem-numero").replace(/[^a-zA-Z0-9_-]/g, "");
    doc.save("Espelho-Devolucao-NF-" + numeroLimpo + ".pdf");
  }

  function gerarPdfDanfeXml(nota) {
    if (!global.jspdf || !global.jspdf.jsPDF) {
      throw new Error("Biblioteca de geração de PDF (jsPDF) não carregada.");
    }

    var jsPDF = global.jspdf.jsPDF;
    var doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    var pageW = doc.internal.pageSize.getWidth();
    var margin = 10;
    var contentW = pageW - margin * 2;
    var y = 10;

    var logoDataUrl = global.TAMANDARE_LOGO_DATA_URL;
    var ehTamandare = /MARQUI|TAMANDARE/i.test(nota.emitente || "");
    var textoX = margin;
    if (ehTamandare && logoDataUrl) {
      var props = doc.getImageProperties(logoDataUrl);
      var ratio = props.width && props.height ? props.width / props.height : 3;
      var logoH = 9;
      doc.addImage(logoDataUrl, "PNG", margin, y, logoH * ratio, logoH);
      textoX = margin + logoH * ratio + 4;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(17, 17, 17);
    doc.text("DANFE — Visualização Completa do XML (NF-e nº " + (nota.numero || "—") + ")", textoX, y + 4.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(80, 80, 80);
    doc.text(
      "Chave: " + U.formatarChave(nota.chave) + (nota.protocolo ? "  |  Protocolo: " + nota.protocolo : ""),
      textoX,
      y + 8.5
    );
    y += 11.5;

    doc.setDrawColor(34, 34, 34);
    doc.setLineWidth(0.4);
    doc.line(margin, y, pageW - margin, y);
    y += 3;

    var t = nota.totais || {};
    var ee = nota.emitEnder || {};
    var de = nota.clienteEnder || {};

    doc.autoTable({
      startY: y,
      margin: { left: margin, right: margin },
      body: [
        [
          { content: "EMITENTE: " + (nota.emitente || "—") + "\nCNPJ/CPF: " + U.formatarDoc(nota.emitDoc) + " · IE: " + (nota.emitIE || "—") + "\nEnd.: " + [ee.logradouro, ee.numero, ee.bairro, ee.municipio, ee.uf].filter(Boolean).join(", "), styles: { cellWidth: contentW * 0.52 } },
          { content: "NATUREZA: " + (nota.natOp || "—") + "\nSÉRIE: " + (nota.serie || "1") + " · EMISSÃO: " + (nota.emissao || "—") + (nota.pedidoGeral ? "\nPEDIDO COMPRA (xPed): " + nota.pedidoGeral : ""), styles: { cellWidth: contentW * 0.48 } }
        ],
        [
          { content: "DESTINATÁRIO: " + (nota.cliente || "—") + "\nCNPJ/CPF: " + U.formatarDoc(nota.clienteDoc) + " · IE: " + (nota.clienteIE || "ISENTO"), styles: { cellWidth: contentW * 0.52 } },
          { content: "ENDEREÇO: " + [de.logradouro, de.numero, de.bairro].filter(Boolean).join(", ") + "\nMUNICÍPIO/UF: " + [de.municipio, de.uf].filter(Boolean).join(" / "), styles: { cellWidth: contentW * 0.48 } }
        ]
      ],
      theme: "grid",
      styles: { font: "helvetica", fontSize: 7.2, cellPadding: 1.8, textColor: [17, 17, 17], lineColor: [60, 60, 60], lineWidth: 0.2 }
    });
    y = doc.lastAutoTable.finalY + 3;

    var totRows = [
      [
        "BC ICMS: " + U.brl(t.vBC),
        "ICMS: " + U.brl(t.vICMS),
        "BC ST: " + U.brl(t.vBCST),
        "ICMS ST: " + U.brl(t.vST),
        "Produtos: " + U.brl(t.vProd)
      ],
      [
        "Frete: " + U.brl(t.vFrete),
        "Desconto: " + U.brl(t.vDesc),
        "IPI: " + U.brl(t.vIPI),
        "PIS / COFINS: " + U.brl(t.vPIS) + " / " + U.brl(t.vCOFINS),
        "TOTAL NF: " + U.brl(t.vNF)
      ]
    ];
    if (t.vBCIBSCBS > 0 || t.vIBS > 0 || t.vCBS > 0) {
      totRows.push([
        "Base IBS/CBS: " + U.brl(t.vBCIBSCBS),
        "CBS: " + U.brl(t.vCBS),
        "IBS UF: " + U.brl(t.vIBSUF),
        "IBS Mun: " + U.brl(t.vIBSMun),
        "Total IBS: " + U.brl(t.vIBS)
      ]);
    }

    doc.autoTable({
      startY: y,
      margin: { left: margin, right: margin },
      body: totRows,
      theme: "grid",
      styles: { font: "helvetica", fontSize: 7, cellPadding: 1.5, fontStyle: "bold", textColor: [17, 17, 17], lineColor: [60, 60, 60], lineWidth: 0.2 }
    });
    y = doc.lastAutoTable.finalY + 3;

    var bodyItens = nota.itens.map(function (it) {
      var ped = it.xPed ? it.xPed + (it.nItemPed ? " / " + it.nItemPed : "") : "—";
      var extras = [];
      if (it.vIPI > 0 || it.ipiCST) extras.push("IPI: " + U.brl(it.vIPI));
      if (it.vPIS > 0 || it.pisCST) extras.push("PIS: " + U.brl(it.vPIS));
      if (it.vCOFINS > 0 || it.cofinsCST) extras.push("COFINS: " + U.brl(it.vCOFINS));
      if (it.vIBS > 0 || it.vCBS > 0) extras.push("IBS: " + U.brl(it.vIBS) + " · CBS: " + U.brl(it.vCBS));

      return [
        it.codigo || "—",
        (it.descricao || "") + (extras.length ? "\n" + extras.join(" | ") : ""),
        ped,
        (it.cst || "—") + "/" + (it.cfop || "—"),
        U.qtdFmt(it.qtd) + " " + (it.unidade || ""),
        U.brl(it.vUn),
        U.brl(it.vProd),
        U.brl(it.vBC),
        U.brl(it.vICMS)
      ];
    });

    doc.autoTable({
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Cód.", "Descrição / Tributos", "Pedido (xPed)", "CST/CFOP", "Qtd.", "Vlr Unit", "Vlr Total", "BC ICMS", "ICMS"]],
      body: bodyItens,
      theme: "grid",
      styles: { font: "helvetica", fontSize: 6.8, cellPadding: 1.3, textColor: [17, 17, 17], lineColor: [60, 60, 60], lineWidth: 0.2 },
      headStyles: { fillColor: [237, 242, 247], textColor: [17, 17, 17], fontStyle: "bold" },
      columnStyles: {
        0: { cellWidth: 13 },
        1: { cellWidth: "auto" },
        2: { cellWidth: 20, fontStyle: "bold" },
        3: { cellWidth: 16 },
        4: { halign: "right", cellWidth: 16 },
        5: { halign: "right", cellWidth: 17 },
        6: { halign: "right", cellWidth: 17 },
        7: { halign: "right", cellWidth: 17 },
        8: { halign: "right", cellWidth: 16 }
      }
    });
    y = doc.lastAutoTable.finalY + 3;

    var obsPartes = [];
    if (nota.pedidoGeral) obsPartes.push("PEDIDO (compra/xPed): " + nota.pedidoGeral);
    if (nota.infCpl) obsPartes.push("INFORMAÇÕES COMPLEMENTARES: " + nota.infCpl);
    if (nota.infAdFisco) obsPartes.push("INFORMAÇÕES AO FISCO: " + nota.infAdFisco);
    if (nota.obsExtras && nota.obsExtras.length) obsPartes.push("OBSERVAÇÕES: " + nota.obsExtras.join(" | "));

    if (obsPartes.length) {
      doc.autoTable({
        startY: y,
        margin: { left: margin, right: margin },
        head: [["Dados Adicionais / Observações"]],
        body: [[obsPartes.join("\n")]],
        theme: "grid",
        styles: { font: "helvetica", fontSize: 7, cellPadding: 1.8, textColor: [17, 17, 17], lineColor: [60, 60, 60], lineWidth: 0.2 },
        headStyles: { fillColor: [237, 242, 247], textColor: [17, 17, 17], fontStyle: "bold" }
      });
    }

    var numeroLimpo = String(nota.numero || "sem-numero").replace(/[^a-zA-Z0-9_-]/g, "");
    doc.save("DANFE-XML-NF-" + numeroLimpo + ".pdf");
  }

  global.PdfGenerator = {
    gerar: gerarPdfEspelho,
    gerarDanfeXml: gerarPdfDanfeXml
  };
})(window);
