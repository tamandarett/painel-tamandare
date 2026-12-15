"use strict";

(function () {
  var U = window.EspelhoUtils;
  var View = window.EspelhoView;

  var nota = null;
  var notaXmlDanfe = null;
  var ultimoEspelho = null;

  var elAbaDevolucao = document.getElementById("abaDevolucao");
  var elAbaVisualizador = document.getElementById("abaVisualizador");
  var elPainelDevolucao = document.getElementById("painelDevolucao");
  var elPainelVisualizador = document.getElementById("painelVisualizador");
  var elDropXmlDanfe = document.getElementById("dropXmlDanfe");
  var elInputXmlDanfe = document.getElementById("arquivoXmlDanfe");
  var elErroXmlDanfe = document.getElementById("erroXmlDanfe");
  var elCardUploadXmlDanfe = document.getElementById("cardUploadXmlDanfe");
  var elResultadoDanfe = document.getElementById("resultadoDanfe");
  var elDanfeContainer = document.getElementById("danfeContainer");

  var elDrop = document.getElementById("drop");
  var elInput = document.getElementById("arquivo");
  var elStatus = document.getElementById("statusLeitura");
  var elErro = document.getElementById("erro");
  var elCardUpload = document.getElementById("cardUpload");
  var elSelecao = document.getElementById("selecao");
  var elResultado = document.getElementById("resultado");
  var elEspelho = document.getElementById("espelho");
  var elItens = document.getElementById("itens");
  var elChkMestre = document.getElementById("chkMestre");
  var elResumo = document.getElementById("resumoSelecao");

  function mostrarErro(msg) {
    elStatus.classList.add("oculto");
    elErro.textContent = msg;
    elErro.classList.remove("oculto");
    elErro.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function limparErro() {
    elErro.textContent = "";
    elErro.classList.add("oculto");
  }

  function mostrarStatus(msg) {
    limparErro();
    elStatus.textContent = msg;
    elStatus.classList.remove("oculto");
  }

  function esconderStatus() {
    elStatus.classList.add("oculto");
  }

  function normalizarNome(nome) {
    return String(nome || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toUpperCase()
      .replace(/^[^A-Z]+/, "");
  }

  // O espelho só faz sentido para nota de venda emitida pela Tamandaré
  // (razão social Marqui Venturini ou Tamandaré Tintas, vários CNPJs).
  function validarNotaEspelho(novaNota) {
    if (novaNota.modelo && novaNota.modelo !== "55") {
      return "Este documento é modelo " + novaNota.modelo + " (não é NF-e modelo 55). O espelho de devolução só é gerado a partir da NF-e de venda da Tamandaré.";
    }
    if (novaNota.tpNF === "0") {
      return "Esta é uma nota de ENTRADA. Para gerar o espelho, carregue a NF-e de venda emitida pela Tamandaré para o cliente.";
    }
    if (novaNota.cStat === "101" || novaNota.cStat === "151") {
      return "Esta NF-e consta como CANCELADA no protocolo de autorização. Não é possível gerar espelho de devolução a partir dela.";
    }
    var emitente = normalizarNome(novaNota.emitente);
    if (emitente && emitente.indexOf("MARQUI") !== 0 && emitente.indexOf("TAMANDARE") !== 0) {
      return (
        "O emitente desta nota é \"" + novaNota.emitente + "\", que não é a Tamandaré Tintas (Marqui Venturini). " +
        "O espelho só pode ser gerado a partir da nossa NF-e de venda. Confira se carregou o arquivo certo" +
        (novaNota.origem === "pdf" ? " — se a leitura do PDF tiver falhado, carregue o XML." : ".")
      );
    }
    if (!emitente && novaNota.origem !== "pdf") {
      return "Não consegui identificar o emitente desta nota. Confira se é a NF-e de venda da Tamandaré.";
    }
    return "";
  }

  // Pop-up de aviso no padrao visual da ferramenta (nunca alert do navegador).
  function mostrarAvisoPopup(texto) {
    document.getElementById("modal-aviso-texto").textContent = texto;
    document.getElementById("modal-aviso").classList.remove("oculto");
    document.getElementById("modal-aviso-ok").focus();
  }

  function fecharAvisoPopup() {
    document.getElementById("modal-aviso").classList.add("oculto");
  }

  function carregarNota(novaNota) {
    if (novaNota && novaNota.origem === "xml") {
      notaXmlDanfe = novaNota;
    }
    var erroValidacao = validarNotaEspelho(novaNota);
    if (erroValidacao) {
      mostrarErro(erroValidacao);
      return;
    }
    nota = novaNota;
    esconderStatus();
    limparErro();
    elResultado.classList.add("oculto");
    elCardUpload.classList.add("oculto");
    mostrarSelecao();
    if (novaNota.origem === "pdf") {
      mostrarAvisoPopup(
        "Dados extraídos do DANFE em PDF. Confira os valores antes de enviar ao cliente " +
        "(quando disponível, prefira o arquivo XML). O ICMS-ST não é lido do PDF: se a nota " +
        "tiver itens com ST, use o XML para o espelho sair completo."
      );
    }
  }

  function alternarModo(modo) {
    var ehDev = modo === "devolucao";
    elAbaDevolucao.classList.toggle("ativo", ehDev);
    elAbaVisualizador.classList.toggle("ativo", !ehDev);
    elPainelDevolucao.classList.toggle("oculto", !ehDev);
    elPainelVisualizador.classList.toggle("oculto", ehDev);

    if (!ehDev && notaXmlDanfe) {
      exibirDanfeXml(notaXmlDanfe);
    }
  }

  function exibirDanfeXml(notaObj) {
    notaXmlDanfe = notaObj;
    elErroXmlDanfe.classList.add("oculto");
    elCardUploadXmlDanfe.classList.add("oculto");
    elDanfeContainer.innerHTML = window.DanfeViewer.renderizar(notaObj);
    elResultadoDanfe.classList.remove("oculto");
  }

  function resetarDanfeXml() {
    notaXmlDanfe = null;
    elInputXmlDanfe.value = "";
    elErroXmlDanfe.classList.add("oculto");
    elResultadoDanfe.classList.add("oculto");
    elCardUploadXmlDanfe.classList.remove("oculto");
  }

  function tratarArquivoXmlDanfe(file) {
    if (!file) return;
    file
      .text()
      .then(function (txt) {
        var parsed = window.XmlNFeParser.parse(txt, false);
        exibirDanfeXml(parsed);
      })
      .catch(function (e) {
        elErroXmlDanfe.textContent = "Não consegui ler esse XML: " + e.message;
        elErroXmlDanfe.classList.remove("oculto");
      });
  }

  function resetarParaUpload() {
    nota = null;
    elInput.value = "";
    limparErro();
    esconderStatus();
    elSelecao.classList.add("oculto");
    elResultado.classList.add("oculto");
    elCardUpload.classList.remove("oculto");
  }

  function mostrarSelecao() {
    var msgOrigem = View.alertaOrigem(nota);
    var divOrigem = document.getElementById("alertaOrigem");
    divOrigem.textContent = msgOrigem;
    divOrigem.classList.toggle("oculto", !msgOrigem);

    var msgPerfil = View.alertaPerfil(nota);
    var divPerfil = document.getElementById("alertaPerfil");
    divPerfil.textContent = msgPerfil;
    divPerfil.classList.toggle("oculto", !msgPerfil);

    document.getElementById("cabecalhoNota").innerHTML =
      "<strong>Nota original nº " + U.esc(nota.numero || "—") + "</strong>" +
      (nota.emissao ? " · emitida em " + U.esc(nota.emissao) : "") +
      " · <span style='text-transform:uppercase'>" + U.esc(nota.origem) + "</span>" +
      "<br>Emitente: " + U.esc(nota.emitente || "—") +
      "<br>Cliente: " + U.esc(nota.cliente || "—") +
      (nota.chave ? "<br>Chave de acesso: " + U.esc(U.formatarChave(nota.chave)) : "") +
      (nota.ficticio ? "<br><strong>Exemplo fictício — dados inventados apenas para teste.</strong>" : "");

    elItens.innerHTML = "";
    nota.itens.forEach(function (item, idx) {
      var tr = document.createElement("tr");
      tr.innerHTML =
        '<td class="col-chk"><input type="checkbox" data-idx="' + idx + '"></td>' +
        "<td><strong>" + U.esc(item.descricao) + "</strong><br>" +
        '<span class="item-sub">Cód. ' + U.esc(item.codigo) +
        " · NCM " + U.esc(item.ncm || "—") +
        " · CFOP venda " + U.esc(item.cfop || "—") +
        " · CST " + U.esc(item.cst || "—") + "</span></td>" +
        '<td class="num">' + U.qtdFmt(item.qtd) + " " + U.esc(item.unidade) + "</td>" +
        '<td class="num"><input type="number" min="0" max="' + item.qtd + '" step="any" value="0" data-qtd="' + idx + '"></td>' +
        '<td class="num" data-cel="vProd"></td>' +
        '<td class="num" data-cel="vDesc"></td>' +
        '<td class="num" data-cel="vBC"></td>' +
        '<td class="num" data-cel="vICMS"></td>';
      elItens.appendChild(tr);
    });

    elChkMestre.checked = false;
    elSelecao.classList.remove("oculto");
    atualizarValores();
  }

  function selecoes() {
    if (!nota) return [];
    return nota.itens.map(function (item, idx) {
      var chk = elItens.querySelector('input[type="checkbox"][data-idx="' + idx + '"]');
      var inp = elItens.querySelector('input[data-qtd="' + idx + '"]');
      var q = Math.min(Math.max(U.num(inp.value), 0), item.qtd);
      return {
        item: item,
        qtdDigitada: q,
        ativo: chk.checked && q > 0,
        calc: U.proporcional(item, q)
      };
    });
  }

  function atualizarValores() {
    var lista = selecoes();
    var ativos = 0;
    var todosMarcados = lista.length > 0;

    lista.forEach(function (s, idx) {
      var tr = elItens.children[idx];
      var chk = tr.querySelector('input[type="checkbox"]');
      if (!chk.checked) todosMarcados = false;
      if (s.ativo) ativos++;

      ["vProd", "vDesc", "vBC", "vICMS"].forEach(function (campo) {
        tr.querySelector('[data-cel="' + campo + '"]').textContent = s.ativo ? U.brl(s.calc[campo]) : "—";
      });
    });

    elChkMestre.checked = todosMarcados;
    elResumo.textContent = ativos + " de " + lista.length + (ativos === 1 ? " item selecionado" : " itens selecionados");
  }

  function marcarTodos(marcar) {
    if (!nota) return;
    nota.itens.forEach(function (item, idx) {
      var chk = elItens.querySelector('input[type="checkbox"][data-idx="' + idx + '"]');
      var inp = elItens.querySelector('input[data-qtd="' + idx + '"]');
      chk.checked = marcar;
      // Selecionar já preenche a quantidade total; o operador reduz se for parcial
      inp.value = marcar ? item.qtd : 0;
    });
    atualizarValores();
  }

  function devolucaoTotal() {
    if (!nota) return;
    nota.itens.forEach(function (item, idx) {
      var chk = elItens.querySelector('input[type="checkbox"][data-idx="' + idx + '"]');
      var inp = elItens.querySelector('input[data-qtd="' + idx + '"]');
      chk.checked = true;
      inp.value = item.qtd;
    });
    atualizarValores();
  }

  function gerarEspelho() {
    if (!nota) return;

    // Verifica se há algum item marcado com quantidade zerada
    var marcadosZerados = [];
    nota.itens.forEach(function (item, idx) {
      var chk = elItens.querySelector('input[type="checkbox"][data-idx="' + idx + '"]');
      var inp = elItens.querySelector('input[data-qtd="' + idx + '"]');
      if (chk && chk.checked && U.num(inp.value) <= 0) {
        marcadosZerados.push({ idx: idx, inp: inp });
      }
    });

    if (marcadosZerados.length) {
      mostrarErro(
        "Há " +
          marcadosZerados.length +
          (marcadosZerados.length === 1 ? " item selecionado com quantidade zerada." : " itens selecionados com quantidade zerada.") +
          " Informe a quantidade a devolver ou desmarque o item antes de gerar o espelho."
      );
      marcadosZerados[0].inp.focus();
      return;
    }

    var lista = selecoes();
    var sel = lista.filter(function (s) {
      return s.ativo;
    });

    if (!sel.length) {
      mostrarErro("Selecione ao menos um item e informe a quantidade a devolver.");
      return;
    }

    limparErro();
    var ehTotal =
      sel.length === nota.itens.length &&
      sel.every(function (s) {
        return Math.abs(s.qtdDigitada - s.item.qtd) < 0.0001;
      });

    ultimoEspelho = { sel: sel, ehTotal: ehTotal };
    elEspelho.innerHTML = View.gerarHtmlEspelho(nota, sel, ehTotal);
    elResultado.classList.remove("oculto");
    View.renderizarQRCodes();

    var btnCopiar = document.getElementById("btnCopiarDados");
    if (btnCopiar) {
      btnCopiar.addEventListener("click", function () {
        var texto = document.getElementById("textoDadosAdicionais").textContent;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(texto).then(function () {
            btnCopiar.textContent = "Copiado!";
            setTimeout(function () {
              btnCopiar.textContent = "Copiar texto";
            }, 1800);
          });
        }
      });
    }

    elResultado.scrollIntoView({ behavior: "smooth" });
  }

  function salvarPdf() {
    if (!nota || !ultimoEspelho) return;
    try {
      limparErro();
      window.PdfGenerator.gerar(nota, ultimoEspelho.sel, ultimoEspelho.ehTotal);
    } catch (e) {
      mostrarErro("Não consegui gerar o PDF: " + e.message);
    }
  }

  function tratarArquivo(file) {
    if (!file) return;
    var nome = (file.name || "").toLowerCase();
    var ehPdf = file.type === "application/pdf" || nome.endsWith(".pdf");

    if (ehPdf) {
      mostrarStatus("Lendo DANFE em PDF...");
      file
        .arrayBuffer()
        .then(function (buf) {
          return window.PdfDanfeParser.parse(buf);
        })
        .then(carregarNota)
        .catch(function (e) {
          mostrarErro("Não consegui ler esse PDF: " + e.message);
        });
    } else {
      mostrarStatus("Lendo XML da NF-e...");
      file
        .text()
        .then(function (txt) {
          return window.XmlNFeParser.parse(txt, false);
        })
        .then(carregarNota)
        .catch(function (e) {
          mostrarErro("Não consegui ler esse XML: " + e.message);
        });
    }
  }

  document.getElementById("modal-aviso-ok").addEventListener("click", fecharAvisoPopup);
  document.getElementById("modal-aviso").addEventListener("click", function (e) {
    if (e.target === this) fecharAvisoPopup();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") fecharAvisoPopup();
  });

  document.getElementById("btnArquivo").addEventListener("click", function () {
    elInput.click();
  });

  elInput.addEventListener("change", function () {
    if (elInput.files[0]) tratarArquivo(elInput.files[0]);
  });

  ["dragover", "dragenter"].forEach(function (ev) {
    elDrop.addEventListener(ev, function (e) {
      e.preventDefault();
      elDrop.classList.add("over");
    });
  });

  ["dragleave", "drop"].forEach(function (ev) {
    elDrop.addEventListener(ev, function (e) {
      e.preventDefault();
      elDrop.classList.remove("over");
    });
  });

  elDrop.addEventListener("drop", function (e) {
    var f = e.dataTransfer.files[0];
    if (f) tratarArquivo(f);
  });

  elChkMestre.addEventListener("change", function () {
    marcarTodos(elChkMestre.checked);
  });

  document.getElementById("btnSelecionarTodos").addEventListener("click", function () {
    marcarTodos(true);
  });

  document.getElementById("btnLimparSelecao").addEventListener("click", function () {
    marcarTodos(false);
  });

  document.getElementById("btnDevolucaoTotal").addEventListener("click", devolucaoTotal);
  document.getElementById("btnTrocarNota").addEventListener("click", resetarParaUpload);
  elItens.addEventListener("input", function (e) {
    var target = e.target;
    if (target && target.matches('input[type="number"][data-qtd]')) {
      var idx = target.getAttribute("data-qtd");
      var chk = elItens.querySelector('input[type="checkbox"][data-idx="' + idx + '"]');
      if (chk) {
        chk.checked = U.num(target.value) > 0;
      }
    }
    atualizarValores();
  });

  elItens.addEventListener("change", function (e) {
    var target = e.target;
    if (target && target.matches('input[type="checkbox"][data-idx]')) {
      var idx = target.getAttribute("data-idx");
      var inp = elItens.querySelector('input[data-qtd="' + idx + '"]');
      if (inp && !target.checked) {
        inp.value = 0;
      }
    }
    atualizarValores();
  });
  document.getElementById("btnGerar").addEventListener("click", gerarEspelho);
  document.getElementById("btnSalvarPdf").addEventListener("click", salvarPdf);
  document.getElementById("btnAjustar").addEventListener("click", function () {
    elSelecao.scrollIntoView({ behavior: "smooth" });
  });

  elAbaDevolucao.addEventListener("click", function () {
    alternarModo("devolucao");
  });

  elAbaVisualizador.addEventListener("click", function () {
    alternarModo("visualizador");
  });

  document.getElementById("btnArquivoXmlDanfe").addEventListener("click", function () {
    elInputXmlDanfe.click();
  });

  elInputXmlDanfe.addEventListener("change", function () {
    if (elInputXmlDanfe.files[0]) tratarArquivoXmlDanfe(elInputXmlDanfe.files[0]);
  });

  ["dragover", "dragenter"].forEach(function (ev) {
    elDropXmlDanfe.addEventListener(ev, function (e) {
      e.preventDefault();
      elDropXmlDanfe.classList.add("over");
    });
  });

  ["dragleave", "drop"].forEach(function (ev) {
    elDropXmlDanfe.addEventListener(ev, function (e) {
      e.preventDefault();
      elDropXmlDanfe.classList.remove("over");
    });
  });

  elDropXmlDanfe.addEventListener("drop", function (e) {
    var f = e.dataTransfer.files[0];
    if (f) tratarArquivoXmlDanfe(f);
  });

  document.getElementById("btnTrocarXmlDanfe").addEventListener("click", resetarDanfeXml);

  document.getElementById("btnSalvarPdfDanfe").addEventListener("click", function () {
    if (!notaXmlDanfe) return;
    try {
      window.PdfGenerator.gerarDanfeXml(notaXmlDanfe);
    } catch (e) {
      elErroXmlDanfe.textContent = "Não consegui gerar o PDF do DANFE: " + e.message;
      elErroXmlDanfe.classList.remove("oculto");
    }
  });
})();
