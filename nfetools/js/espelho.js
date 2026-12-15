"use strict";

(function (global) {
  var U = global.EspelhoUtils;

  function alertaPerfil(nota) {
    if (nota.clienteEhPF) {
      return "⚠️ Destinatário pessoa física (CPF): não é contribuinte do ICMS — quem emite a nota de entrada é a Tamandaré Tintas. O espelho abaixo serve apenas como referência de valores.";
    }
    var nome = (nota.cliente || "").trim();
    var semPontuacao = nome.replace(/[.\-/]/g, "");
    var padraoMEI = /^\d{8}\s/.test(semPontuacao) || /\d{11}$/.test(semPontuacao);
    if (padraoMEI) {
      return "⚠️ A razão social do cliente segue o padrão de MEI. Confirme na consulta do SIMEI (link no Painel Rápido): se for MEI estabelecido em SP, quem emite a nota de entrada é a Tamandaré Tintas.";
    }
    if (nota.clienteIndIE === "9" || !nota.clienteIE) {
      return "⚠️ Cliente sem inscrição estadual nesta nota (não contribuinte). Verifique no SINTEGRA/SIMEI: se for MEI de SP ou não contribuinte, quem emite a nota de entrada é a Tamandaré Tintas. Se for construtora não contribuinte, ela emite a devolução sem destacar o ICMS (se tiver atividade sujeita ao ICMS, destaca normalmente).";
    }
    return "";
  }

  function alertaOrigem(nota) {
    if (nota.origem !== "pdf") return "";
    var msg = "ℹ️ Dados extraídos do DANFE em PDF. Confira os valores antes de enviar ao cliente (quando disponível, prefira o arquivo XML).";
    if (nota.stRateado) {
      msg += " O ICMS-ST foi lido do total da nota e rateado entre os itens.";
    }
    if (nota.descontoRateado) {
      msg += " O desconto total da nota foi rateado entre os itens no padrão GIX.";
    }
    return msg;
  }

  function textoDadosAdicionais(nota, ehDevolucaoTotal) {
    var tipo = ehDevolucaoTotal ? "total" : "parcial";
    var partes = ["Devolução " + tipo + " referente à NF-e nº " + (nota.numero || "—")];
    if (nota.emissao) partes.push("emitida em " + nota.emissao);
    if (nota.chave) partes.push("chave de acesso " + nota.chave);
    return partes.join(", ") + ".";
  }

  function gerarHtmlEspelho(nota, sel, ehDevolucaoTotal) {
    var tot = {
      vProd: 0,
      vDesc: 0,
      vFrete: 0,
      vSeg: 0,
      vOutro: 0,
      vIPI: 0,
      vBC: 0,
      vICMS: 0,
      vBCST: 0,
      vICMSST: 0,
      vIBS: 0,
      vCBS: 0
    };

    var linhas = sel
      .map(function (s) {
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

        return (
          "<tr>" +
          "<td>" + U.esc(s.item.codigo) + "</td>" +
          "<td><strong>" + U.esc(s.item.descricao) + "</strong>" +
          "<br><span class='item-sub'>NCM " + U.esc(s.item.ncm || "—") +
          " · CFOP venda " + U.esc(s.item.cfop || "—") +
          " · CST " + U.esc(s.item.cst || "—") + "</span></td>" +
          '<td class="num">' + U.qtdFmt(s.calc.qtd) + " " + U.esc(s.item.unidade) + "</td>" +
          '<td class="num">' + U.brl(s.item.vUn) + "</td>" +
          '<td class="num">' + U.brl(s.calc.vProd) + "</td>" +
          '<td class="num">' + U.brl(s.calc.vDesc) + "</td>" +
          '<td class="num">' + U.brl(s.calc.vBC) + "</td>" +
          '<td class="num">' + (s.item.pICMS ? U.qtdFmt(s.item.pICMS) + "%" : "—") + "</td>" +
          '<td class="num">' + U.brl(s.calc.vICMS) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    var vTotal = U.r2(tot.vProd - tot.vDesc + tot.vFrete + tot.vSeg + tot.vOutro + tot.vIPI + tot.vICMSST);
    var inter = U.ehInterestadual(nota);
    var p = inter ? "6" : "5";
    var dadosAdic = textoDadosAdicionais(nota, ehDevolucaoTotal);
    var temIbsCbs = U.r2(tot.vIBS) > 0 || U.r2(tot.vCBS) > 0;

    return (
      '<div class="espelho-cabecalho">' +
        '<div class="espelho-cabecalho-esq">' +
          '<img src="assets/img/logo.png" alt="Tamandaré Tintas" class="espelho-logo">' +
          "<div>" +
            "<h2>Espelho para Nota Fiscal de Devolução</h2>" +
          "</div>" +
        "</div>" +
      "</div>" +
      '<div class="aviso">ESPELHO DE ORIENTAÇÃO — NÃO É DOCUMENTO FISCAL. Utilize os dados abaixo apenas como referência para emissão da sua NF-e de devolução. Os valores estão sujeitos à conferência pelo emitente e pela nossa equipe fiscal.</div>' +
      '<p class="meta">' +
        "Referente à NF-e nº <strong>" + U.esc(nota.numero || "—") + "</strong>" +
        (nota.emissao ? " · Emissão: <strong>" + U.esc(nota.emissao) + "</strong>" : "") +
        (nota.chave ? "<br>Chave de acesso: <strong>" + U.esc(U.formatarChave(nota.chave)) + "</strong>" : "") +
        "<br>Quem devolve (emitente da devolução): <strong>" + U.esc(nota.cliente || "—") + "</strong>" +
        (nota.clienteDoc ? " · CNPJ/CPF " + U.esc(U.formatarDoc(nota.clienteDoc)) : "") +
        "<br>Destinatário da devolução: <strong>" + U.esc(nota.emitente || "—") + "</strong>" +
        (nota.emitDoc ? " · CNPJ/CPF " + U.esc(U.formatarDoc(nota.emitDoc)) : "") +
        (nota.ficticio ? "<br><strong>Exemplo fictício — dados inventados apenas para teste.</strong>" : "") +
      "</p>" +
      "<h3>Itens e valores (espelho da nota original, proporcional à quantidade devolvida)</h3>" +
      '<div class="tabela-scroll">' +
        "<table>" +
          "<thead><tr>" +
            "<th>Cód.</th><th>Descrição</th><th class='num'>Qtd.</th><th class='num'>Preço unit.</th>" +
            "<th class='num'>Valor</th><th class='num'>Desconto</th><th class='num'>Base ICMS</th>" +
            "<th class='num'>Alíq.</th><th class='num'>ICMS</th>" +
          "</tr></thead>" +
          "<tbody>" + linhas + "</tbody>" +
        "</table>" +
      "</div>" +
      '<div class="totais">' +
        "Total dos produtos: <strong>" + U.brl(U.r2(tot.vProd)) + "</strong>" +
        "<br>Desconto: <strong>" + U.brl(U.r2(tot.vDesc)) + "</strong>" +
        (U.r2(tot.vFrete) > 0 ? "<br>Frete: <strong>" + U.brl(U.r2(tot.vFrete)) + "</strong>" : "") +
        (U.r2(tot.vSeg) > 0 ? "<br>Seguro: <strong>" + U.brl(U.r2(tot.vSeg)) + "</strong>" : "") +
        (U.r2(tot.vOutro) > 0 ? "<br>Outras despesas: <strong>" + U.brl(U.r2(tot.vOutro)) + "</strong>" : "") +
        (U.r2(tot.vIPI) > 0 ? "<br>IPI: <strong>" + U.brl(U.r2(tot.vIPI)) + "</strong>" : "") +
        (U.r2(tot.vICMSST) > 0
          ? "<br>ICMS-ST retido anteriormente: <strong>" + U.brl(U.r2(tot.vICMSST)) + "</strong>" +
            (U.r2(tot.vBCST) > 0 ? " · Base de cálculo do ICMS-ST: <strong>" + U.brl(U.r2(tot.vBCST)) + "</strong>" : "")
          : "") +
        "<br>Valor total da devolução: <strong>" + U.brl(vTotal) + "</strong>" +
        "<br>Base de cálculo do ICMS: <strong>" + U.brl(U.r2(tot.vBC)) + "</strong> · Valor do ICMS: <strong>" + U.brl(U.r2(tot.vICMS)) + "</strong>" +
        (temIbsCbs
          ? "<br>IBS / CBS proporcional: IBS <strong>" + U.brl(U.r2(tot.vIBS)) + "</strong> · CBS <strong>" + U.brl(U.r2(tot.vCBS)) + "</strong>"
          : "") +
      "</div>" +
      "<h3>Dados Adicionais (informações complementares para a NF-e)</h3>" +
      '<div class="dados-adicionais-box">' +
        '<p class="dados-adicionais-texto" id="textoDadosAdicionais">' + U.esc(dadosAdic) + "</p>" +
        '<button type="button" class="sec btn-pequeno nao-imprimir" id="btnCopiarDados">Copiar texto</button>' +
      "</div>" +
      "<h3>Como emitir conforme o seu caso</h3>" +
      "<ul>" +
        "<li><strong>Contribuinte do ICMS:</strong> emita a devolução como espelho da nota original, <strong>destacando o ICMS</strong> (no total e em cada produto CST 000) com a mesma base e alíquota dos itens acima (proporcional na devolução parcial).</li>" +
        "<li><strong>Construtora não contribuinte:</strong> emita espelhando os elementos da nota original, mas <strong>sem destacar o ICMS</strong>. CFOP " + p + ".210 se a obra é para terceiros; " + p + ".949 se é obra própria. Se a construtora tiver atividade sujeita ao ICMS (contribuinte), devolve destacando o ICMS como no item acima.</li>" +
        "<li><strong>Simples Nacional:</strong> na devolução por NF-e (modelo 55), destaque a base de cálculo e o ICMS nos campos próprios utilizando o <strong>CSOSN 900</strong> (Resolução CGSN nº 140/2018, art. 59, § 9º).</li>" +
        "<li><strong>MEI (Estado de SP) ou cliente sem inscrição estadual:</strong> você não emite a nota — a Tamandaré Tintas emite a nota de entrada. Fale com a loja.</li>" +
      "</ul>" +
      "<h3>CFOP da devolução (conforme o CFOP/CST da venda e o motivo da compra)</h3>" +
      '<div class="tabela-scroll">' +
        "<table>" +
          "<thead><tr><th>Venda</th><th>Uso e consumo</th><th>Industrialização</th><th>Comercialização</th></tr></thead>" +
          "<tbody>" +
            "<tr><td>" + p + ".102 / CST 000</td><td>" + p + ".556</td><td>" + p + ".201</td><td>" + p + ".202</td></tr>" +
            (inter
              ? "<tr><td>6.403 ou 6.404 / CST 010</td><td>6.413</td><td>6.410</td><td>6.411</td></tr>"
              : "<tr><td>5.405 / CST 060</td><td>5.413</td><td>5.410</td><td>5.411</td></tr>") +
            "<tr><td>Construtora</td><td colspan='3'>" + p + ".210 (obra para terceiros) · " + p + ".949 (obra própria)</td></tr>" +
          "</tbody>" +
        "</table>" +
      "</div>" +
      (inter && U.r2(tot.vICMSST) > 0
        ? '<p class="alerta">Devolução interestadual com ICMS-ST: o tratamento do ICMS-ST pode variar conforme o acordo entre os estados. <strong>Confirme com seu contador</strong> antes de emitir.</p>'
        : "") +
      "<h3>Embasamento legal (aponte a câmera ou clique)</h3>" +
      '<div class="qr-unico">' +
        '<canvas id="qrEmbasamento"></canvas>' +
        '<div class="qr-unico-info">' +
          "<strong>Consulte a fundamentação legal completa</strong>" +
          "<p>Veja todas as normas da SEFAZ-SP e legislação aplicável (Regra Geral, Simples Nacional, Construtoras e MEI/SP):</p>" +
          '<a href="embasamento.html" target="_blank" rel="noopener">Abrir página de embasamento legal</a>' +
        "</div>" +
      "</div>" +
      '<footer class="rodape-legal">' +
        "<strong>Aviso importante:</strong> Este espelho foi gerado automaticamente por sistema auxiliar e pode conter eventuais imprecisões de leitura ou cálculo. A conferência final dos valores, tributos e CFOP é de responsabilidade do emitente da nota de devolução. A Tamandaré Tintas reserva-se o direito de recusar notas fiscais emitidas em desacordo com a legislação vigente ou com a nota fiscal original, bem como de solicitar correção ou nova emissão quando necessário." +
      "</footer>"
    );
  }

  function urlEmbasamento() {
    try {
      return new URL("embasamento.html", global.location.href).href;
    } catch (e) {
      return "embasamento.html";
    }
  }

  function renderizarQRCodes() {
    if (!global.QRCode) return;
    var canvas = document.getElementById("qrEmbasamento");
    if (canvas) {
      global.QRCode.toCanvas(canvas, urlEmbasamento(), { width: 112, margin: 1 });
    }
  }

  global.EspelhoView = {
    alertaPerfil: alertaPerfil,
    alertaOrigem: alertaOrigem,
    gerarHtmlEspelho: gerarHtmlEspelho,
    renderizarQRCodes: renderizarQRCodes
  };
})(window);
