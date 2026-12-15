"use strict";

(function (global) {
  var U = global.EspelhoUtils;

  if (global.pdfjsLib && global.pdfjsLib.GlobalWorkerOptions) {
    global.pdfjsLib.GlobalWorkerOptions.workerSrc = "js/vendor/pdf.worker.min.js";
  }

  function agruparLinhas(items, viewportHeight) {
    var palavras = items
      .filter(function (it) {
        return it.str && it.str.trim();
      })
      .map(function (it) {
        return {
          str: it.str.trim(),
          x: it.transform[4],
          y: viewportHeight - it.transform[5],
          w: it.width || 0
        };
      });

    palavras.sort(function (a, b) {
      if (Math.abs(a.y - b.y) > 2.5) return a.y - b.y;
      return a.x - b.x;
    });

    var linhas = [];
    palavras.forEach(function (p) {
      var ultima = linhas[linhas.length - 1];
      if (ultima && Math.abs(ultima.y - p.y) <= 2.5) {
        ultima.palavras.push(p);
      } else {
        linhas.push({ y: p.y, palavras: [p] });
      }
    });

    linhas.forEach(function (l) {
      l.palavras.sort(function (a, b) {
        return a.x - b.x;
      });
      l.texto = l.palavras
        .map(function (p) {
          return p.str;
        })
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    });

    return linhas;
  }

  function valorAposRotulo(textoCompleto, regexRotulo) {
    var m = textoCompleto.match(regexRotulo);
    return m ? m[1].trim() : "";
  }

  function extrairCabecalho(linhasTodas) {
    var textos = linhasTodas.map(function (l) {
      return l.texto;
    });
    var bloco = textos.join("\n");

    // Chave de acesso: 44 dígitos (com ou sem espaços)
    var chave = "";
    var mChave = bloco.match(/\b(\d{4}(?:\s*\d{4}){10})\b/);
    if (mChave) {
      chave = mChave[1].replace(/\s+/g, "");
    }

    // Número da NF-e: ex. "Nº 000.205.808" ou "N° 000.205.808"
    var numero = "";
    var mNum = bloco.match(/N[º°]\s*([\d.]+)/);
    if (mNum) {
      numero = mNum[1].replace(/\./g, "").replace(/^0+/, "") || mNum[1].replace(/\./g, "");
    } else if (chave.length === 44) {
      numero = chave.slice(25, 34).replace(/^0+/, "");
    }

    // Emitente: primeiro nome após o canhoto "RECEBEMOS DE ..." ou linha antes do endereço
    var emitente = "";
    var mCanhoto = bloco.match(/RECEBEMOS DE\s+(.+?)\s+(?:\(\d+\)|OS PRODUTOS)/i);
    if (mCanhoto) {
      emitente = U.decodificarEntidades(mCanhoto[1]);
    }
    // Se houver linha de razão social logo após SÉRIE 1 do canhoto, prioriza ela
    for (var i = 0; i < Math.min(linhasTodas.length, 25); i++) {
      var t = linhasTodas[i].texto;
      if (/DANFE/i.test(t) || /CHAVE DE ACESSO/i.test(t)) break;
      if (
        i > 2 &&
        /LTDA|S\.?A\.?|\bME\b|\bEPP\b|EIRELI|COM\b|TINTAS/i.test(t) &&
        !/RECEBEMOS DE|DATA DE RECEBIMENTO|ASSINATURA DO RECEBEDOR/i.test(t)
      ) {
        // Remove eventual "DANFE" colado na mesma linha
        var limpo = t.replace(/\bDANFE\b.*/i, "").trim();
        if (limpo.length > 5) {
          emitente = U.decodificarEntidades(limpo);
          break;
        }
      }
    }

    // CNPJ do emitente: primeiro CNPJ após "INSCRIÇÃO ESTADUAL" do bloco do emitente
    var emitDoc = "";
    var idxDest = textos.findIndex(function (t) {
      return /DESTINAT[ÁA]RIO\s*\/\s*REMETENTE/i.test(t);
    });
    var blocoEmit = textos.slice(0, idxDest > 0 ? idxDest : 30).join("\n");
    var mEmitCnpj = blocoEmit.match(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/);
    if (mEmitCnpj) {
      emitDoc = mEmitCnpj[1].replace(/\D/g, "");
    } else if (chave.length === 44) {
      emitDoc = chave.slice(6, 20);
    }

    // Destinatário / Remetente
    var idxFat = textos.findIndex(function (t, idx) {
      return idx > idxDest && /FATURA|DUPLICATAS|TOTAL DOS PRODUTOS/i.test(t);
    });
    var linhasDest = idxDest >= 0 ? linhasTodas.slice(idxDest, idxFat > idxDest ? idxFat : idxDest + 18) : [];
    var blocoDest = linhasDest
      .map(function (l) {
        return l.texto;
      })
      .join("\n");

    var cliente = "";
    var clienteDoc = "";
    var clienteEhPF = false;
    var emissao = "";
    var clienteIE = "";

    for (var d = 0; d < linhasDest.length; d++) {
      var lt = linhasDest[d].texto;
      if (/NOME\s*\/\s*RAZ[ÃA]O SOCIAL/i.test(lt) && d + 1 < linhasDest.length) {
        var prox = linhasDest[d + 1];
        // Na linha de valores do destinatário: Nome (esq), CNPJ/CPF (meio), Data de Emissão (dir)
        var mDoc = prox.texto.match(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})/);
        if (mDoc) {
          clienteDoc = mDoc[1].replace(/\D/g, "");
          clienteEhPF = clienteDoc.length === 11;
          cliente = U.decodificarEntidades(prox.texto.slice(0, mDoc.index).trim());
        }
        var mData = prox.texto.match(/(\d{2}\/\d{2}\/\d{4})/);
        if (mData) {
          emissao = mData[1];
        }
      }
      if (/INSCRI[ÇC][ÃA]O ESTADUAL/i.test(lt) && d + 1 < linhasDest.length) {
        var proxIE = linhasDest[d + 1].texto;
        // Procura sequência numérica de IE após a UF (ex: "INDAIATUBA (19) 3115-0648 SP 353129108114 11:30:33")
        var mIE = proxIE.match(/\b[A-Z]{2}\s+(\d{6,14})\b/);
        if (mIE) {
          clienteIE = mIE[1];
        }
      }
    }

    // Total de desconto da nota
    var totalProd = 0;
    var totalDesc = 0;
    var idxTot = textos.findIndex(function (t) {
      return /TOTAL DOS PRODUTOS E TOTAL DA NOTA/i.test(t);
    });
    if (idxTot >= 0) {
      for (var k = idxTot; k < Math.min(idxTot + 6, textos.length); k++) {
        if (/VALOR TOTAL DOS PRODUTOS/i.test(textos[k]) && k + 1 < textos.length) {
          var nums = textos[k + 1].match(/\d[\d.]*,\d{2}/g);
          if (nums && nums.length >= 5) {
            totalProd = U.num(nums[0]);
            // Ordem padrão DANFE: vProd, vFrete, vSeg, vDesc, vOutro
            totalDesc = U.num(nums[3]);
          }
          break;
        }
      }
    }

    // Totais de ICMS-ST (bloco "TOTAL DO ICMS / IPI"): o DANFE do GIX nao
    // imprime o ST por item, so nos totais. Ordem: vBC, vICMS, vBCST, vST, vIPI.
    var totalBCST = 0;
    var totalST = 0;
    var idxST = textos.findIndex(function (t) {
      return /BASE DE C[ÁA]LCULO DO ICMS ST/i.test(t);
    });
    if (idxST >= 0 && idxST + 1 < textos.length) {
      var numsST = textos[idxST + 1].match(/\d[\d.]*,\d{2}/g);
      if (numsST && numsST.length >= 5) {
        totalBCST = U.num(numsST[2]);
        totalST = U.num(numsST[3]);
      }
    }

    return {
      totalBCST: totalBCST,
      totalST: totalST,
      numero: numero,
      emissao: emissao,
      chave: chave,
      emitente: emitente,
      emitDoc: emitDoc,
      cliente: cliente,
      clienteDoc: clienteDoc,
      clienteEhPF: clienteEhPF,
      clienteIndIE: clienteIE ? "1" : "9",
      clienteIE: clienteIE,
      totalProd: totalProd,
      totalDesc: totalDesc
    };
  }

  function extrairItens(paginasLinhas) {
    var linhasProd = [];
    var capturando = false;

    for (var p = 0; p < paginasLinhas.length; p++) {
      var linhas = paginasLinhas[p];
      for (var i = 0; i < linhas.length; i++) {
        var t = linhas[i].texto;
        if (/DADOS DOS PRODUTOS\s*\/\s*SERVI[ÇC]OS/i.test(t)) {
          capturando = true;
          continue;
        }
        if (capturando && /DADOS ADICIONAIS|INFORMA[ÇC][ÕO]ES COMPLEMENTARES|RESERVADO AO FISCO/i.test(t)) {
          capturando = false;
          break;
        }
        if (capturando) {
          // Ignora cabeçalho repetido da tabela
          if (/DESCRI[ÇC][ÃA]O DO PRODUTO|CST\s*\/\s*CFOP/i.test(t)) continue;
          linhasProd.push(linhas[i]);
        }
      }
    }

    // Cada item no DANFE GIX começa com "COD - DESCRICAO" (código numérico ou alfanumérico curto antes de " - ")
    var blocos = [];
    var atual = null;
    linhasProd.forEach(function (l) {
      var ehInicio = /^([A-Za-z0-9.\-/]{1,20})\s+-\s+(.+)/.test(l.texto) && l.palavras[0] && l.palavras[0].x < 80;
      if (ehInicio) {
        if (atual) blocos.push(atual);
        atual = [l];
      } else if (atual) {
        atual.push(l);
      }
    });
    if (atual) blocos.push(atual);

    var itens = [];
    blocos.forEach(function (bloco) {
      var textoBloco = bloco
        .map(function (l) {
          return l.texto;
        })
        .join("\n");

      var primeira = bloco[0].texto;
      var mCod = primeira.match(/^([A-Za-z0-9.\-/]{1,20})\s+-\s+(.+)/);
      var codigo = mCod ? mCod[1].trim() : "";
      var descPartes = [];

      // Coleta descrição até NCM ou valores numéricos da coluna direita
      for (var b = 0; b < bloco.length; b++) {
        var linhaPalavrasEsquerda = bloco[b].palavras
          .filter(function (w) {
            return w.x < 175;
          })
          .map(function (w) {
            return w.str;
          })
          .join(" ")
          .trim();

        if (!linhaPalavrasEsquerda) continue;
        if (/^NCM\b/i.test(linhaPalavrasEsquerda)) break;
        if (b === 0 && mCod) {
          var posHifen = linhaPalavrasEsquerda.indexOf(" - ");
          descPartes.push(posHifen >= 0 ? linhaPalavrasEsquerda.slice(posHifen + 3).trim() : linhaPalavrasEsquerda);
        } else {
          descPartes.push(linhaPalavrasEsquerda);
        }
      }

      var ncm = valorAposRotulo(textoBloco, /NCM\s+(\d{8})/i);
      var cst = valorAposRotulo(textoBloco, /CST\s+(\d{3,4})/i);
      var cfop = valorAposRotulo(textoBloco, /CFOP\s+(\d{4})/i);

      // Quantidade, Unidade, Vlr Unit, Vlr Total (faixa central entre x=190 e x=340)
      var qtd = 0;
      var unidade = "UN";
      var vUn = 0;
      var vProd = 0;

      for (var q = 0; q < bloco.length; q++) {
        var linhaQtd = bloco[q].palavras
          .filter(function (w) {
            return w.x >= 185 && w.x <= 345;
          })
          .map(function (w) {
            return w.str;
          })
          .join(" ");
        var mQtd = linhaQtd.match(/(\d[\d.]*,\d{2,4})\s+([A-Z]{1,6})\s+(\d[\d.]*,\d{2,4})\s+(\d[\d.]*,\d{2})/);
        if (mQtd) {
          qtd = U.num(mQtd[1]);
          unidade = mQtd[2];
          vUn = U.num(mQtd[3]);
          vProd = U.num(mQtd[4]);
          break;
        }
      }

      // Tributos por linha (ICMS, IBS/CBS, IPI) na metade direita (x >= 340)
      var vBC = 0;
      var pICMS = 0;
      var vICMS = 0;
      var vBCIBSCBS = 0;
      var vIBS = 0;
      var vCBS = 0;

      bloco.forEach(function (l) {
        var dir = l.palavras
          .filter(function (w) {
            return w.x >= 335;
          })
          .map(function (w) {
            return w.str;
          })
          .join(" ");

        if (/\bICMS\b/i.test(dir) && !/IBS/i.test(dir)) {
          // Ex.: "ICMS 1.475,05 ICMS 18,00% / CBS 0,90% ICMS 265,51 / CBS 10,38"
          // Ou sem CBS: "ICMS 1.475,05 ICMS 18,00% ICMS 265,51"
          var numsDir = dir.match(/\d[\d.]*,\d{2}%?/g) || [];
          if (numsDir.length >= 1) vBC = U.num(numsDir[0]);
          var mAliq = dir.match(/ICMS\s+(\d[\d.]*,\d{2})%/i);
          if (mAliq) pICMS = U.num(mAliq[1]);
          var mValIcms = dir.match(/ICMS\s+(\d[\d.]*,\d{2})(?!\s*%)/gi);
          var ultimoIcms = mValIcms
            ? U.num(mValIcms[mValIcms.length - 1].replace(/ICMS\s+/i, ""))
            : 0;
          if (mValIcms && (mValIcms.length >= 2 || ultimoIcms !== vBC)) {
            vICMS = ultimoIcms;
          } else if (numsDir.length >= 3 && !/CBS/i.test(dir)) {
            vICMS = U.num(numsDir[2]);
          }
          var mValCbs = dir.match(/\/\s*CBS\s+(\d[\d.]*,\d{2})(?!\s*%)/i);
          if (mValCbs) vCBS = U.num(mValCbs[1]);
        } else if (/IBS\s*\/\s*CBS/i.test(dir) || /IBS\s+UF/i.test(dir)) {
          var mBcIbs = dir.match(/IBS\s*\/\s*CBS\s+(\d[\d.]*,\d{2})/i);
          if (mBcIbs) vBCIBSCBS = U.num(mBcIbs[1]);
          var mValIbs = dir.match(/IBS\s+UF\s+(\d[\d.]*,\d{2})(?!\s*%)/i);
          if (mValIbs) vIBS += U.num(mValIbs[1]);
        }
      });

      if (codigo || descPartes.length) {
        itens.push({
          codigo: codigo,
          descricao: U.decodificarEntidades(descPartes.join(" ")),
          ncm: ncm,
          cfop: cfop,
          unidade: unidade,
          qtd: qtd,
          vUn: vUn,
          vProd: vProd,
          vDesc: 0,
          cst: cst,
          vBC: vBC,
          pICMS: pICMS,
          vICMS: vICMS,
          vBCST: 0,
          vICMSST: 0,
          vBCIBSCBS: vBCIBSCBS,
          vIBS: U.r2(vIBS),
          vCBS: U.r2(vCBS)
        });
      }
    });

    return itens;
  }

  function aplicarRateioDesconto(itens, totalDesc, totalProd) {
    if (!totalDesc || totalDesc <= 0 || !itens.length) return false;

    // 1. Verifica se a diferença (vProd - vBC) nos itens já fecha com totalDesc (padrão GIX)
    var somaDif = 0;
    var todosTributados = true;
    itens.forEach(function (it) {
      if (it.vBC > 0 && it.vProd >= it.vBC) {
        somaDif = U.r2(somaDif + (it.vProd - it.vBC));
      } else {
        todosTributados = false;
      }
    });

    if (todosTributados && Math.abs(somaDif - totalDesc) <= 0.05) {
      itens.forEach(function (it) {
        it.vDesc = U.r2(it.vProd - it.vBC);
      });
      return true;
    }

    // 2. Caso contrário, rateia proporcionalmente ao vProd (ajustando centavos no último item)
    var baseTotal =
      totalProd > 0
        ? totalProd
        : itens.reduce(function (acc, it) {
            return acc + it.vProd;
          }, 0);
    if (baseTotal <= 0) return false;

    var acumulado = 0;
    itens.forEach(function (it, idx) {
      if (idx === itens.length - 1) {
        it.vDesc = U.r2(Math.max(0, totalDesc - acumulado));
      } else {
        var d = U.r2((totalDesc * it.vProd) / baseTotal);
        it.vDesc = d;
        acumulado = U.r2(acumulado + d);
      }
    });
    return true;
  }

  // Rateia o ICMS-ST total entre os itens (proporcional ao vProd, centavos
  // ajustados no ultimo item), ja que o DANFE nao traz o ST por item.
  // Prefere itens com CST de ST (10/30/60/70); se nenhum, rateia entre todos.
  function aplicarRateioST(itens, totalBCST, totalST) {
    if ((!totalST || totalST <= 0) && (!totalBCST || totalBCST <= 0)) return false;
    if (!itens.length) return false;

    var comST = itens.filter(function (it) {
      return /(10|30|60|70)$/.test(String(it.cst || ""));
    });
    var alvo = comST.length ? comST : itens;
    var baseTotal = alvo.reduce(function (acc, it) {
      return acc + it.vProd;
    }, 0);
    if (baseTotal <= 0) return false;

    var acumBC = 0;
    var acumST = 0;
    alvo.forEach(function (it, idx) {
      if (idx === alvo.length - 1) {
        it.vBCST = U.r2(Math.max(0, totalBCST - acumBC));
        it.vICMSST = U.r2(Math.max(0, totalST - acumST));
      } else {
        it.vBCST = U.r2((totalBCST * it.vProd) / baseTotal);
        it.vICMSST = U.r2((totalST * it.vProd) / baseTotal);
        acumBC = U.r2(acumBC + it.vBCST);
        acumST = U.r2(acumST + it.vICMSST);
      }
    });
    return true;
  }

  async function parsePdfDanfe(arrayBuffer) {
    if (!global.pdfjsLib) {
      throw new Error("Biblioteca de leitura de PDF não carregada.");
    }

    var pdf = await global.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    var paginasLinhas = [];

    for (var p = 1; p <= pdf.numPages; p++) {
      var page = await pdf.getPage(p);
      var viewport = page.getViewport({ scale: 1 });
      var content = await page.getTextContent();
      paginasLinhas.push(agruparLinhas(content.items, viewport.height));
    }

    var todasLinhas = paginasLinhas.reduce(function (acc, l) {
      return acc.concat(l);
    }, []);

    if (!todasLinhas.length) {
      throw new Error(
        "Este PDF não possui texto selecionável (pode ser um arquivo escaneado ou imagem). Use o XML da NF-e ou um DANFE em PDF digital."
      );
    }

    var cab = extrairCabecalho(todasLinhas);
    var itens = extrairItens(paginasLinhas);

    if (!itens.length) {
      throw new Error(
        "Não consegui identificar a tabela de produtos neste PDF. Verifique se é um DANFE padrão ou carregue o arquivo XML."
      );
    }

    var descontoRateado = aplicarRateioDesconto(itens, cab.totalDesc, cab.totalProd);
    var stRateado = aplicarRateioST(itens, cab.totalBCST, cab.totalST);

    return {
      origem: "pdf",
      descontoRateado: descontoRateado,
      stRateado: stRateado,
      ficticio: false,
      numero: cab.numero,
      emissao: cab.emissao,
      chave: cab.chave,
      emitente: cab.emitente,
      emitDoc: cab.emitDoc,
      cliente: cab.cliente,
      clienteDoc: cab.clienteDoc,
      clienteEhPF: cab.clienteEhPF,
      clienteIndIE: cab.clienteIndIE,
      clienteIE: cab.clienteIE,
      itens: itens
    };
  }

  global.PdfDanfeParser = {
    parse: parsePdfDanfe
  };
})(window);
