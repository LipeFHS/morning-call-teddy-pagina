/*
 * Página do Morning Call Teddy e desenho do card.
 *
 * Na página: lê ultimo.json (gerado por scripts/montar-pagina.js), mostra a
 * última abertura e o último fechamento, copia o texto, desenha o card em um
 * canvas (1080 x 1350) e usa o compartilhamento do celular quando existe.
 * Confere se há texto novo a cada 5 minutos e quando a aba volta a ficar visível.
 *
 * No modo card (window.CARD_EDICAO definido por scripts/gerar-card.js): só
 * desenha o card e escreve o PNG em <pre id="png"> para o Chrome sem janela.
 *
 * As funções puras do início também rodam no Node (tests/pagina.test.js).
 */
(function () {
  'use strict';

  const FUSO = 'America/Sao_Paulo';
  const INTERVALO_MS = 5 * 60 * 1000;
  const CORES = {
    laranja: '#EB6625',
    preto: '#0A0A0C',
    creme: '#F3EFE9',
    branco: '#FFFFFF',
    apagado: '#A39C94',
    linha: '#2B2826',
    cartao: '#18161A',
    alta: '#41D18A',
    queda: '#FF6E61',
  };

  /**
   * Logo oficial da Teddy Open Finance, versão negativa (branco e laranja #EB6625, para
   * fundo escuro). Cópia exata de pagina/logo-teddy-negativo.svg, que vem de
   * assets/logo-teddy-negativo.svg do pacote de design da marca (teddy-design). Embutida
   * aqui para o card não depender de arquivo nem de rede (o teste confere que as duas
   * cópias são iguais). Nunca redesenhar nem recolorir: para trocar, troque o arquivo.
   */
  const LOGO_TEDDY_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"200 145 1525 792\" width=\"1525\" height=\"792\"><path d=\"M1379.9 606.0 C1375.7 613.5 1370.0 619.3 1362.7 623.4 C1355.5 627.5 1347.3 629.5 1338.3 629.5 C1329.3 629.5 1321.1 627.5 1313.8 623.4 C1306.5 619.3 1300.8 613.5 1296.6 606.0 C1292.4 598.4 1290.4 589.5 1290.4 579.2 C1290.4 568.9 1292.4 559.9 1296.6 552.4 C1300.8 544.9 1306.5 539.1 1313.7 535.0 C1320.9 530.9 1329.1 528.9 1338.3 528.9 C1347.5 528.9 1355.7 530.9 1362.9 535.0 C1370.2 539.1 1375.9 544.9 1380.0 552.4 C1384.2 559.9 1386.3 568.9 1386.3 579.2 C1386.3 589.5 1384.2 598.4 1379.9 606.0 M1131.6 606.0 C1127.3 613.5 1121.6 619.3 1114.4 623.4 C1107.1 627.5 1099.0 629.5 1090.0 629.5 C1080.9 629.5 1072.8 627.5 1065.4 623.4 C1058.1 619.3 1052.4 613.5 1048.2 606.0 C1044.1 598.4 1042.0 589.5 1042.0 579.2 C1042.0 568.9 1044.1 559.9 1048.2 552.4 C1052.4 544.9 1058.1 539.1 1065.3 535.0 C1072.6 530.9 1080.8 528.9 1090.0 528.9 C1099.1 528.9 1107.3 530.9 1114.6 535.0 C1121.8 539.1 1127.5 544.9 1131.7 552.4 C1135.8 559.9 1137.9 568.9 1137.9 579.2 C1137.9 589.5 1135.8 598.4 1131.6 606.0 M808.5 548.9 C809.5 539.4 814.0 531.8 822.1 526.1 C830.2 520.3 840.4 517.5 852.6 517.5 C864.6 517.5 874.2 520.3 881.5 526.1 C888.7 531.8 892.4 539.4 892.6 548.9 Z M1634.4 468.4 L1590.6 614.0 L1545.4 468.4 L1464.1 468.4 L1464.1 380.3 L1385.8 380.3 L1385.8 481.6 C1380.5 477.5 1375.0 474.0 1369.1 471.2 C1355.9 465.1 1341.3 462.0 1325.4 462.0 C1309.1 462.0 1294.1 464.9 1280.6 470.9 C1267.0 476.9 1255.3 485.1 1245.3 495.7 C1235.3 506.4 1227.6 518.8 1222.2 532.9 C1219.2 540.7 1217.1 548.8 1215.8 557.2 L1215.8 380.3 L1137.5 380.3 L1137.5 481.6 C1132.2 477.5 1126.6 474.0 1120.7 471.2 C1107.5 465.1 1093.0 462.0 1077.0 462.0 C1060.7 462.0 1045.8 464.9 1032.2 470.9 C1018.7 476.9 1006.9 485.1 997.0 495.7 C987.0 506.4 979.3 518.8 973.8 532.9 C971.3 539.5 969.4 546.3 968.1 553.3 C967.7 550.7 967.2 548.2 966.6 545.6 C962.8 528.9 955.9 514.2 945.9 501.6 C935.9 489.1 923.1 479.4 907.7 472.4 C892.3 465.5 874.6 462.0 854.7 462.0 C836.9 462.0 820.6 464.9 805.8 470.6 C791.0 476.3 778.1 484.4 767.2 494.8 C756.3 505.2 747.8 517.5 741.8 531.8 C735.8 546.0 732.8 561.8 732.8 579.0 C732.8 602.5 737.9 623.0 748.2 640.6 C758.4 658.1 772.8 671.8 791.3 681.6 C809.8 691.5 831.3 696.4 856.0 696.4 C867.2 696.4 879.0 695.1 891.5 692.7 C904.0 690.3 915.7 687.0 926.6 682.9 C937.6 678.9 946.5 674.2 953.2 669.1 L929.5 616.8 C918.4 623.8 907.0 629.0 895.4 632.2 C883.7 635.4 871.3 637.0 857.9 637.0 C847.5 637.0 838.2 635.5 830.2 632.4 C822.2 629.3 815.8 625.0 811.2 619.6 C806.5 614.2 804.0 607.8 803.5 600.5 L966.5 600.5 C966.6 599.9 966.7 599.3 966.8 598.7 C968.8 614.5 973.2 628.6 980.1 641.2 C989.7 658.8 1002.8 672.4 1019.3 682.0 C1035.9 691.6 1054.6 696.4 1075.5 696.4 C1096.0 696.4 1113.7 692.0 1128.6 683.3 C1136.7 678.5 1143.5 672.8 1148.9 666.4 L1148.9 689.9 L1215.8 689.9 L1215.8 602.7 C1217.9 616.9 1222.1 629.7 1228.4 641.2 C1238.0 658.8 1251.1 672.4 1267.7 682.0 C1284.2 691.6 1303.0 696.4 1323.9 696.4 C1344.4 696.4 1362.1 692.0 1376.9 683.3 C1385.1 678.5 1391.8 672.8 1397.2 666.4 L1397.2 689.9 L1464.1 689.9 L1464.1 476.8 L1546.5 689.9 L1544.3 696.8 C1542.3 703.7 1538.6 708.6 1533.1 711.4 C1527.7 714.3 1521.4 715.7 1514.2 715.7 C1509.1 715.7 1503.6 715.0 1497.9 713.6 C1492.1 712.1 1486.9 710.2 1482.2 707.8 L1465.8 772.9 C1474.3 777.4 1483.6 780.6 1493.9 782.7 C1504.2 784.8 1514.7 785.8 1525.4 785.8 C1539.3 785.8 1552.5 783.4 1565.0 778.5 C1577.4 773.6 1588.9 765.6 1599.4 754.3 C1609.8 743.1 1618.9 727.9 1626.5 708.8 L1717.0 468.4 Z\" fill=\"#FFFFFF\"/><path d=\"M515.1 919.5 C519.5 919.5 523.6 918.7 527.4 917.2 C531.2 915.6 534.5 913.5 537.4 910.6 C540.2 907.8 542.4 904.4 544.0 900.5 C545.7 896.5 546.5 892.1 546.5 887.2 C546.5 880.7 545.1 875.0 542.3 870.2 C539.5 865.4 535.7 861.6 531.0 859.0 C526.2 856.3 520.9 855.0 515.1 855.0 C510.7 855.0 506.6 855.7 502.8 857.3 C499.0 858.8 495.6 861.0 492.8 863.8 C489.9 866.6 487.7 870.0 486.1 874.0 C484.5 877.9 483.7 882.4 483.7 887.2 C483.7 893.7 485.1 899.4 487.9 904.2 C490.6 909.0 494.4 912.8 499.2 915.4 C503.9 918.1 509.2 919.5 515.1 919.5 M515.1 929.9 C508.9 929.9 503.3 928.8 498.1 926.7 C492.9 924.5 488.3 921.5 484.5 917.6 C480.6 913.8 477.6 909.3 475.4 904.1 C473.3 898.9 472.2 893.3 472.2 887.2 C472.2 881.1 473.3 875.5 475.4 870.3 C477.6 865.1 480.6 860.6 484.5 856.8 C488.3 852.9 492.9 849.9 498.1 847.8 C503.3 845.6 508.9 844.5 515.1 844.5 C521.1 844.5 526.8 845.6 532.0 847.8 C537.2 850.0 541.7 853.0 545.6 856.9 C549.5 860.8 552.5 865.4 554.7 870.5 C556.9 875.7 557.9 881.3 557.9 887.2 C557.9 893.3 556.9 898.9 554.7 904.1 C552.5 909.3 549.5 913.8 545.6 917.6 C541.7 921.5 537.2 924.5 532.0 926.7 C526.8 928.8 521.1 929.9 515.1 929.9\" fill=\"#FFFFFF\"/><path d=\"M597.5 885.7 L615.2 885.7 C621.0 885.7 625.4 884.5 628.5 882.1 C631.7 879.7 633.2 876.0 633.2 871.1 C633.2 866.4 631.6 862.7 628.4 860.0 C625.2 857.4 620.9 856.1 615.4 856.1 L597.5 856.1 Z M586.5 928.2 L586.5 846.3 L615.1 846.3 C620.9 846.3 625.9 847.3 630.3 849.2 C634.6 851.2 638.0 854.0 640.5 857.7 C643.0 861.4 644.2 865.8 644.2 870.9 C644.2 876.2 643.1 880.6 640.8 884.3 C638.5 887.9 635.1 890.6 630.8 892.5 C626.4 894.4 621.1 895.4 614.9 895.4 L597.5 895.4 L597.5 928.2 Z\" fill=\"#FFFFFF\"/><path d=\"M671.4 928.2 L671.4 846.3 L722.8 846.3 L722.8 856.1 L682.4 856.1 L682.4 880.5 L717.5 880.5 L717.5 889.9 L682.4 889.9 L682.4 918.3 L723.1 918.3 L723.1 928.2 Z\" fill=\"#FFFFFF\"/><path d=\"M753.9 928.2 L753.9 846.3 L764.1 846.3 L808.0 908.9 L808.0 846.3 L818.8 846.3 L818.8 928.2 L808.5 928.2 L764.7 864.9 L764.7 928.2 Z\" fill=\"#FFFFFF\"/><path d=\"M893.4 928.2 L893.4 846.3 L942.9 846.3 L942.9 856.4 L904.4 856.4 L904.4 882.1 L939.4 882.1 L939.4 892.0 L904.4 892.0 L904.4 928.2 Z\" fill=\"#FFFFFF\"/><path d=\"M972.5 846.3 L983.5 846.3 L983.5 928.2 L972.5 928.2 Z\" fill=\"#FFFFFF\"/><path d=\"M1017.2 928.2 L1017.2 846.3 L1027.5 846.3 L1071.3 908.9 L1071.3 846.3 L1082.1 846.3 L1082.1 928.2 L1071.8 928.2 L1028.0 864.9 L1028.0 928.2 Z\" fill=\"#FFFFFF\"/><path d=\"M1129.3 898.0 L1159.5 898.0 L1144.0 859.9 Z M1106.4 928.2 L1138.6 846.3 L1150.0 846.3 L1183.2 928.2 L1170.8 928.2 L1162.7 907.6 L1126.2 907.6 L1118.4 928.2 Z\" fill=\"#FFFFFF\"/><path d=\"M1207.4 928.2 L1207.4 846.3 L1217.7 846.3 L1261.5 908.9 L1261.5 846.3 L1272.3 846.3 L1272.3 928.2 L1262.0 928.2 L1218.2 864.9 L1218.2 928.2 Z\" fill=\"#FFFFFF\"/><path d=\"M1343.1 929.9 C1334.7 929.9 1327.3 928.1 1320.9 924.6 C1314.6 921.1 1309.7 916.1 1306.2 909.7 C1302.7 903.3 1301.0 895.8 1301.0 887.2 C1301.0 881.0 1302.0 875.3 1304.1 870.1 C1306.1 864.9 1309.0 860.4 1312.8 856.6 C1316.6 852.8 1321.1 849.8 1326.3 847.7 C1331.4 845.6 1337.1 844.5 1343.2 844.5 C1349.2 844.5 1354.5 845.3 1359.0 846.8 C1363.5 848.3 1367.4 850.4 1370.7 853.2 L1364.9 862.2 C1362.2 859.8 1359.1 858.0 1355.6 856.9 C1352.1 855.7 1348.3 855.1 1344.0 855.1 C1339.2 855.1 1334.9 855.9 1331.0 857.4 C1327.1 858.8 1323.7 861.0 1321.0 863.8 C1318.2 866.5 1316.1 869.9 1314.7 873.8 C1313.2 877.8 1312.4 882.2 1312.4 887.1 C1312.4 893.9 1313.7 899.7 1316.4 904.5 C1319.0 909.3 1322.7 912.9 1327.6 915.4 C1332.4 918.0 1338.1 919.2 1344.7 919.2 C1349.0 919.2 1353.0 918.6 1357.0 917.3 C1360.9 916.0 1364.5 914.0 1368.0 911.1 L1373.1 920.4 C1369.1 923.6 1364.6 926.0 1359.6 927.5 C1354.7 929.1 1349.2 929.9 1343.1 929.9\" fill=\"#FFFFFF\"/><path d=\"M1399.3 928.2 L1399.3 846.3 L1450.6 846.3 L1450.6 856.1 L1410.2 856.1 L1410.2 880.5 L1445.4 880.5 L1445.4 889.9 L1410.2 889.9 L1410.2 918.3 L1450.9 918.3 L1450.9 928.2 Z\" fill=\"#FFFFFF\"/><path d=\"M354.6 253.4 L294.0 253.4 C281.4 253.4 271.3 263.6 271.3 276.1 L271.3 336.7 C271.3 349.2 281.4 359.3 294.0 359.3 L354.6 359.3 C367.1 359.3 377.2 349.2 377.2 336.7 L377.2 276.1 C377.2 263.6 367.1 253.4 354.6 253.4\" fill=\"#EB6625\"/><path d=\"M253.9 198.3 L225.4 198.3 C219.5 198.3 214.7 203.1 214.7 209.0 L214.7 237.5 C214.7 243.3 219.5 248.1 225.4 248.1 L253.9 248.1 C259.7 248.1 264.5 243.3 264.5 237.5 L264.5 209.0 C264.5 203.1 259.7 198.3 253.9 198.3\" fill=\"#EB6625\"/><path d=\"M257.8 381.5 L221.5 381.5 C214.0 381.5 207.9 387.6 207.9 395.1 L207.9 431.4 C207.9 438.9 214.0 444.9 221.5 444.9 L257.8 444.9 C265.2 444.9 271.3 438.9 271.3 431.4 L271.3 395.1 C271.3 387.6 265.2 381.5 257.8 381.5\" fill=\"#EB6625\"/><path d=\"M408.0 153.5 L369.2 153.5 C361.2 153.5 354.7 160.0 354.7 168.1 L354.7 206.9 C354.7 214.9 361.2 221.4 369.2 221.4 L408.0 221.4 C416.0 221.4 422.5 214.9 422.5 206.9 L422.5 168.1 C422.5 160.0 416.0 153.5 408.0 153.5\" fill=\"#EB6625\"/><path d=\"M685.7 695.2 C675.1 698.2 663.8 699.6 651.9 699.6 C625.0 699.6 604.0 692.1 588.8 677.1 C573.6 662.1 566.0 639.7 566.0 610.1 L566.0 524.2 L522.8 524.2 L522.8 459.4 L566.0 459.4 L566.0 393.0 L648.5 393.0 L648.5 459.4 L700.2 459.4 L700.2 524.2 L648.5 524.2 L648.5 596.8 C648.5 607.9 651.1 615.8 656.4 620.3 C661.7 624.9 668.2 627.1 675.9 627.1 C680.5 627.1 685.0 626.6 689.6 625.4 C694.3 624.3 698.5 622.6 702.5 620.3 L712.2 684.7 C705.1 688.8 696.3 692.3 685.7 695.2 M791.3 681.6 C772.8 671.8 758.4 658.1 748.2 640.6 C737.9 623.0 732.8 602.5 732.8 579.0 C732.8 561.8 735.8 546.0 741.8 531.8 C747.8 517.5 756.3 505.2 767.2 494.8 C778.1 484.4 791.0 476.3 805.8 470.6 C818.1 465.8 831.5 463.1 845.9 462.3 L845.9 424.6 C845.9 372.4 803.6 330.1 751.4 330.1 L601.9 330.1 C591.5 330.1 583.0 321.7 583.0 311.2 L583.0 285.7 C583.0 265.0 566.2 248.1 545.4 248.1 L444.7 248.1 C424.0 248.1 407.1 265.0 407.1 285.7 L407.1 361.3 C407.1 373.6 397.2 383.6 384.9 383.6 L338.8 383.6 C318.1 383.6 301.2 400.4 301.2 421.2 L301.2 521.9 C301.2 542.6 318.1 559.5 338.8 559.5 L385.3 559.5 C395.7 559.5 404.2 567.9 404.2 578.4 L404.2 677.4 C404.2 729.5 446.5 771.8 498.6 771.8 L751.4 771.8 C797.3 771.8 835.4 739.2 844.0 696.0 C824.3 694.6 806.7 689.8 791.3 681.6\" fill=\"#EB6625\"/></svg>\n";
  /** Largura / altura do desenho (viewBox 1525 x 792). */
  const LOGO_PROPORCAO = 1525 / 792;

  // ------------------------------------------------------- funções puras

  function escaparHtml(s) {
    const mapa = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(s).replace(/[&<>"']/g, (c) => mapa[c]);
  }

  /** Mostra o *negrito* do WhatsApp como negrito, depois de escapar o HTML. */
  function whatsappParaHtml(texto) {
    return escaparHtml(texto).replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>');
  }

  function hojeSP(agora) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(agora || new Date());
  }

  /** "01/12 às 08:12" no fuso de São Paulo. */
  function quandoSP(iso) {
    const d = new Date(iso);
    const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' }).format(d);
    const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    return `${dia} às ${hora}`;
  }

  function nomeArquivo(edicao) {
    return `morning-call-${edicao.modo}-${edicao.data}.png`;
  }

  /** Quebra o texto em linhas que cabem em `largura`, usando a medida do canvas. */
  function quebrarLinhas(texto, largura, medir) {
    const linhas = [];
    let atual = '';
    for (const p of String(texto).split(/\s+/).filter(Boolean)) {
      const tentativa = atual ? `${atual} ${p}` : p;
      if (!atual || medir(tentativa) <= largura) atual = tentativa;
      else {
        linhas.push(atual);
        atual = p;
      }
    }
    if (atual) linhas.push(atual);
    return linhas;
  }

  /**
   * Até `max` linhas; se sobrar texto, a última termina em reticências
   * cortando palavras até caber. Nunca devolve linha mais larga que `largura`.
   */
  function linhasComLimite(texto, largura, medir, max) {
    const linhas = quebrarLinhas(texto, largura, medir);
    if (linhas.length <= max) return linhas;
    const visiveis = linhas.slice(0, max);
    visiveis[max - 1] = reticencias(visiveis[max - 1], largura, medir);
    return visiveis;
  }

  const CONECTIVO_FINAL = /\s+(?:e|ou|de|do|da|dos|das|no|na|nos|nas|em|o|a|os|as|ao|com|para)$/i;

  /** Corta palavras até caber com "…", sem terminar em conectivo nem pontuação. */
  function reticencias(linha, largura, medir) {
    let u = linha;
    while (u.includes(' ') && medir(`${u}…`) > largura) u = u.slice(0, u.lastIndexOf(' '));
    while (u.includes(' ') && CONECTIVO_FINAL.test(u)) u = u.replace(CONECTIVO_FINAL, '');
    return `${u.replace(/[,;:.]$/, '')}…`;
  }

  /**
   * Como linhasComLimite, mas a primeira linha tem largura `larg1` (depois de um
   * rótulo) e as seguintes `larg2`.
   */
  function quebrarComRecuo(texto, larg1, larg2, medir, max) {
    const linhas = [];
    let atual = '';
    for (const p of String(texto).split(/\s+/).filter(Boolean)) {
      const limite = linhas.length === 0 ? larg1 : larg2;
      const tentativa = atual ? `${atual} ${p}` : p;
      if (!atual || medir(tentativa) <= limite) atual = tentativa;
      else {
        linhas.push(atual);
        atual = p;
      }
    }
    if (atual) linhas.push(atual);
    if (linhas.length <= max) return linhas;
    const visiveis = linhas.slice(0, max);
    visiveis[max - 1] = reticencias(visiveis[max - 1], max === 1 ? larg1 : larg2, medir);
    return visiveis;
  }

  /** Edições em ordem: a publicada por último primeiro. */
  function ordenarEdicoes(ultimo) {
    return ['abertura', 'fechamento']
      .map((m) => ultimo && ultimo[m])
      .filter(Boolean)
      .sort((a, b) => (b.data + b.publicado_em).localeCompare(a.data + a.publicado_em));
  }

  /** Aviso para quem vai enviar quando o texto não é de hoje. */
  function alertaDeData(edicao, hoje) {
    if (edicao.data === hoje) return '';
    const resto = edicao.modo === 'fechamento'
      ? 'O fechamento de hoje sai no fim do dia.'
      : 'A abertura de hoje ainda não foi publicada.';
    return `Atenção: este texto é de ${edicao.data_br}. ${resto}`;
  }

  /** Primeira letra maiúscula, sem mexer no resto (subtítulo do card). */
  function capitalizar(texto) {
    const t = String(texto || '');
    return t ? t[0].toLocaleUpperCase('pt-BR') + t.slice(1) : t;
  }

  /** Cor da variação: bolsa em verde ou vermelho; câmbio e referência neutros. */
  function corDaVariacao(item) {
    if (item.tipo === 'cambio' || item.tipo === 'referencia') return 'neutra';
    return item.sinal > 0 ? 'alta' : item.sinal < 0 ? 'queda' : 'neutra';
  }

  const puras = {
    escaparHtml, whatsappParaHtml, hojeSP, quandoSP, nomeArquivo, quebrarLinhas,
    linhasComLimite, quebrarComRecuo, ordenarEdicoes, alertaDeData, corDaVariacao, capitalizar,
    LOGO_TEDDY_SVG, LOGO_PROPORCAO,
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = puras;
    return;
  }

  // ------------------------------------------------------------- imagem

  const L = 1080;
  const A = 1350;
  const M = 80;
  const LARGURA = L - 2 * M;
  const TOPO_RODAPE = A - 170;

  function fonte(peso, px) {
    return `${peso} ${px}px Montserrat, Arial, sans-serif`;
  }

  /** Logo oficial já carregada como imagem (null se não carregou). */
  let logo = null;

  /**
   * Carrega a logo oficial como imagem a partir do SVG embutido. Como data URI, não suja
   * o canvas (o card continua exportável) e não depende de arquivo nem de rede.
   */
  function carregarLogo() {
    return new Promise((ok) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => ok(null);
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(LOGO_TEDDY_SVG)}`;
    });
  }

  async function carregarFontes() {
    if (!document.fonts || !document.fonts.load) return;
    try {
      await Promise.all([400, 500, 600, 700, 800].map((p) => document.fonts.load(fonte(p, 40))));
    } catch (e) { /* segue com a fonte reserva */ }
  }

  function espacamento(ctx, px) {
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
  }

  function medidor(ctx) {
    return (t) => ctx.measureText(t).width;
  }

  function triangulo(ctx, x, y, tam, sinal) {
    ctx.beginPath();
    if (sinal > 0) {
      ctx.moveTo(x, y); ctx.lineTo(x + tam, y); ctx.lineTo(x + tam / 2, y - tam * 0.9);
    } else {
      ctx.moveTo(x, y - tam * 0.9); ctx.lineTo(x + tam, y - tam * 0.9); ctx.lineTo(x + tam / 2, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  /** Variação alinhada à direita em `xDireita`, com triângulo de alta ou queda. */
  function variacao(ctx, item, xDireita, y, px) {
    const cor = { alta: CORES.alta, queda: CORES.queda, neutra: CORES.creme }[corDaVariacao(item)];
    ctx.font = fonte(700, px);
    ctx.fillStyle = cor;
    ctx.textAlign = 'right';
    ctx.fillText(item.variacao, xDireita, y);
    const larg = ctx.measureText(item.variacao).width;
    ctx.textAlign = 'left';
    if (item.sinal !== 0) {
      ctx.fillStyle = corDaVariacao(item) === 'neutra' ? CORES.laranja : cor;
      triangulo(ctx, xDireita - larg - px * 0.75, y - px * 0.12, px * 0.5, item.sinal);
    }
  }

  const LOGO_X = M;
  const LOGO_Y = 52;
  const LOGO_LARGURA = 176;
  /** Quanto o título desce para dar lugar à logo (altura da logo + respiro). */
  const DESCE_TITULO = 36;

  /**
   * Marca no topo: a logo oficial da Teddy e, ao lado, o nome do produto. Se a logo não
   * carregou (só na página, nunca no card, que falha em vez de sair sem ela), cai no
   * nome em texto.
   */
  function marca(ctx) {
    const altura = LOGO_LARGURA / LOGO_PROPORCAO;
    const meio = LOGO_Y + altura / 2;
    ctx.font = fonte(600, 22);
    ctx.fillStyle = CORES.creme;
    espacamento(ctx, 4);
    if (logo) {
      ctx.drawImage(logo, LOGO_X, LOGO_Y, LOGO_LARGURA, altura);
      const xDivisor = LOGO_X + LOGO_LARGURA + 26;
      ctx.fillStyle = CORES.apagado;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(xDivisor, meio - 26, 2, 52);
      ctx.globalAlpha = 1;
      ctx.fillStyle = CORES.creme;
      ctx.fillText('MORNING CALL', xDivisor + 26, meio + 8);
    } else {
      ctx.fillText('MORNING CALL TEDDY', M, meio + 8);
    }
    espacamento(ctx, 0);
  }

  /** Cabeçalho comum; devolve o y logo abaixo da data. */
  function base(ctx, edicao, palavra, resto, px) {
    ctx.fillStyle = CORES.preto;
    ctx.fillRect(0, 0, L, A);
    const luz = ctx.createRadialGradient(L, 0, 0, L, 0, 820);
    luz.addColorStop(0, 'rgba(235, 102, 37, 0.38)');
    luz.addColorStop(1, 'rgba(235, 102, 37, 0)');
    ctx.fillStyle = luz;
    ctx.fillRect(0, 0, L, A);

    marca(ctx);

    const y1 = 120 + DESCE_TITULO + px;
    const y2 = 120 + DESCE_TITULO + px * 2.05;
    ctx.font = fonte(800, px);
    ctx.fillStyle = CORES.branco;
    ctx.fillText(palavra, M, y1);
    ctx.font = fonte(400, px);
    ctx.fillStyle = CORES.creme;
    ctx.fillText(resto, M, y2);
    ctx.font = fonte(700, 30);
    ctx.fillStyle = CORES.laranja;
    ctx.fillText(edicao.data_br, M, y2 + 52);
    return y2 + 52;
  }

  function rodape(ctx, edicao) {
    ctx.fillStyle = CORES.linha;
    ctx.fillRect(M, TOPO_RODAPE, LARGURA, 2);
    ctx.font = fonte(400, 20);
    ctx.fillStyle = CORES.apagado;
    let y = TOPO_RODAPE + 38;
    for (const l of linhasComLimite(edicao.rodape, LARGURA, medidor(ctx), 3)) {
      ctx.fillText(l, M, y);
      y += 28;
    }
    ctx.font = fonte(800, 28);
    ctx.fillStyle = CORES.laranja;
    ctx.fillText('Teddy Open Finance', M, A - 42);
  }

  function rotuloSecao(ctx, texto, y) {
    ctx.font = fonte(700, 22);
    ctx.fillStyle = CORES.laranja;
    espacamento(ctx, 3);
    ctx.fillText(texto.toUpperCase(), M, y);
    espacamento(ctx, 0);
  }

  /** Linha de número. "referencia" (PTAX) é menor, apagada e sem variação. */
  function linhaNumero(ctx, item, y, px, altura) {
    ctx.fillStyle = CORES.linha;
    ctx.fillRect(M, y, LARGURA, 2);
    const ref = item.tipo === 'referencia';
    const tam = ref ? Math.round(px * 0.75) : px;
    const yTexto = y + altura / 2 + tam * 0.36;
    ctx.font = fonte(600, tam);
    ctx.fillStyle = ref ? CORES.apagado : CORES.creme;
    ctx.fillText(ref ? `${item.rotulo}, referência do BC` : item.rotulo, M, yTexto);
    if (item.valor) {
      ctx.font = fonte(ref ? 600 : 700, tam);
      ctx.fillStyle = ref ? CORES.apagado : CORES.branco;
      ctx.textAlign = 'right';
      ctx.fillText(item.valor, L - M - 230, yTexto);
      ctx.textAlign = 'left';
    }
    if (item.variacao) variacao(ctx, item, L - M, yTexto, tam);
  }

  function linhasDeNumeros(ctx, itens, y, px, altura) {
    for (const item of itens) {
      const h = item.tipo === 'referencia' ? Math.round(altura * 0.66) : altura;
      linhaNumero(ctx, item, y, px, h);
      y += h;
    }
    ctx.fillStyle = CORES.linha;
    ctx.fillRect(M, y, LARGURA, 2);
    return y;
  }

  function marcaDagua(ctx, faixa) {
    ctx.save();
    ctx.translate(L / 2, A / 2);
    ctx.rotate(-Math.PI / 7);
    ctx.textAlign = 'center';
    ctx.font = fonte(800, 170);
    ctx.fillStyle = 'rgba(235, 102, 37, 0.30)';
    ctx.fillText(String(faixa).startsWith('TESTE') ? 'TESTE' : 'RASCUNHO', 0, 60);
    ctx.restore();
    ctx.fillStyle = CORES.laranja;
    ctx.fillRect(0, 0, L, 56);
    ctx.font = fonte(800, 26);
    ctx.fillStyle = CORES.preto;
    ctx.textAlign = 'center';
    ctx.fillText(typeof faixa === 'string' ? faixa : 'RASCUNHO: NÃO ENVIAR', L / 2, 38);
    ctx.textAlign = 'left';
  }

  function desenharFechamento(ctx, edicao) {
    const p = edicao.painel;
    let y = base(ctx, edicao, 'Fechamento', 'do mercado', 92);
    // Temas no subtítulo, como na abertura (a agenda de amanhã fica só no texto)
    if (p.temas) y = temas(ctx, capitalizar(p.temas), y + 8);
    y = linhasDeNumeros(ctx, p.linhas, y + 40, 38, p.temas ? 100 : 110);
    if (y > TOPO_RODAPE - 10) console.warn(`card do fechamento passou do espaço: y = ${Math.round(y)}`);
    rodape(ctx, edicao);
  }

  /** Temas em uma linha; se não couber, fonte menor e até 2 linhas com reticências. */
  function temas(ctx, texto, y) {
    let px = 30;
    let linhas;
    for (;;) {
      ctx.font = fonte(500, px);
      linhas = quebrarLinhas(texto, LARGURA, medidor(ctx));
      if (linhas.length === 1 || px <= 22) break;
      px -= 2;
    }
    if (linhas.length > 1) linhas = linhasComLimite(texto, LARGURA, medidor(ctx), 2);
    ctx.fillStyle = CORES.creme;
    for (const l of linhas) {
      y += px * 1.3;
      ctx.fillText(l, M, y);
    }
    return y;
  }

  function cartoesJuros(ctx, juros, y) {
    const gap = 12;
    const largura = (LARGURA - gap * (juros.length - 1)) / juros.length;
    const altura = 104;
    juros.forEach((j, i) => {
      const x = M + i * (largura + gap);
      ctx.fillStyle = CORES.cartao;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, largura, altura, 12);
      else ctx.rect(x, y, largura, altura);
      ctx.fill();
      ctx.font = fonte(600, 17);
      ctx.fillStyle = CORES.apagado;
      ctx.fillText(j.rotulo, x + 16, y + 28);
      ctx.font = fonte(800, 34);
      ctx.fillStyle = CORES.branco;
      ctx.fillText(j.valor, x + 16, y + 70);
      ctx.font = fonte(500, 15);
      ctx.fillStyle = CORES.laranja;
      ctx.fillText(j.nota, x + 16, y + 92);
    });
    return y + altura;
  }

  /** Agenda: "Rótulo:" em negrito e o texto em até 2 linhas (a primeira começa depois do rótulo). */
  function agenda(ctx, itens, y) {
    const px = 24;
    const lh = 32;
    for (const item of itens) {
      ctx.font = fonte(700, px);
      const rotulo = `${item.rotulo}: `;
      const recuo = ctx.measureText(rotulo).width;
      y += lh;
      ctx.fillStyle = CORES.creme;
      ctx.fillText(rotulo, M, y);
      ctx.font = fonte(400, px);
      const linhas = quebrarComRecuo(item.texto, LARGURA - recuo, LARGURA, medidor(ctx), 2);
      linhas.forEach((l, i) => {
        if (i > 0) y += lh;
        ctx.fillText(l, i === 0 ? M + recuo : M, y);
      });
    }
    return y;
  }

  function desenharAbertura(ctx, edicao) {
    const p = edicao.painel;
    let y = base(ctx, edicao, 'Abertura', 'do mercado', 64);
    y = temas(ctx, capitalizar(p.temas), y + 8) + 52;
    rotuloSecao(ctx, 'Mercado', y);
    y = linhasDeNumeros(ctx, p.mercado, y + 12, 31, 58);
    if (p.juros.length) {
      y += 42;
      rotuloSecao(ctx, 'Juros e crédito', y);
      y = cartoesJuros(ctx, p.juros, y + 14);
    }
    if (p.agenda) {
      y += 42;
      rotuloSecao(ctx, 'Agenda do dia', y);
      y = agenda(ctx, p.agenda, y + 2);
    }
    if (y > TOPO_RODAPE - 10) console.warn(`card da abertura passou do espaço: y = ${Math.round(y)}`);
    rodape(ctx, edicao);
  }

  async function desenhar(edicao) {
    await carregarFontes();
    if (!logo) logo = await carregarLogo();
    const canvas = document.createElement('canvas');
    canvas.width = L;
    canvas.height = A;
    const ctx = canvas.getContext('2d');
    ctx.textBaseline = 'alphabetic';
    if (edicao.modo === 'abertura') desenharAbertura(ctx, edicao);
    else desenharFechamento(ctx, edicao);
    if (edicao.painel.rascunho) marcaDagua(ctx, edicao.painel.rascunho);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
    return { canvas, blob, url: URL.createObjectURL(blob) };
  }

  /** A Montserrat declarada em @font-face carregou (e não caiu na fonte reserva)? */
  function montserratCarregada() {
    if (!document.fonts) return false;
    for (const f of document.fonts) {
      if (f.family.replace(/['"]/g, '') === 'Montserrat' && f.status === 'loaded') return true;
    }
    return false;
  }

  // Modo card: só desenha e entrega o PNG ao Chrome sem janela.
  if (window.CARD_EDICAO) {
    desenhar(window.CARD_EDICAO).then(({ canvas }) => {
      const fonte = document.createElement('pre');
      fonte.id = 'fonte';
      fonte.textContent = montserratCarregada() ? 'ok' : 'falhou';
      document.body.appendChild(fonte);
      // Como a fonte: sem a logo oficial o card não é gerado (scripts/gerar-card.js confere)
      const logoEl = document.createElement('pre');
      logoEl.id = 'logo';
      logoEl.textContent = logo ? 'ok' : 'falhou';
      document.body.appendChild(logoEl);
      const pre = document.createElement('pre');
      pre.id = 'png';
      pre.textContent = canvas.toDataURL('image/png');
      document.body.appendChild(pre);
      document.title = 'card-pronto';
    });
    return;
  }

  // ------------------------------------------------------------- página

  const conteudo = document.getElementById('conteudo');
  const rodapePagina = document.getElementById('rodape');
  const toastEl = document.getElementById('toast');
  const estado = { carimbo: null, edicoes: {}, imagens: {} };
  let toastTimer = null;

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('visivel');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visivel'), 3200);
  }

  async function copiarTexto(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch (e) { /* tenta o método antigo */ }
    const ta = document.createElement('textarea');
    ta.value = texto;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function podeCompartilharArquivo() {
    try {
      const teste = new File([new Blob(['x'], { type: 'image/png' })], 'teste.png', { type: 'image/png' });
      return Boolean(navigator.canShare && navigator.canShare({ files: [teste] }));
    } catch (e) {
      return false;
    }
  }

  function htmlEdicao(edicao, hoje, compartilhar) {
    const titulo = edicao.modo === 'abertura' ? '<strong>Abertura</strong> do mercado' : '<strong>Fechamento</strong> do mercado';
    const alerta = alertaDeData(edicao, hoje);
    return `
      <section class="edicao" aria-labelledby="t-${edicao.modo}">
        <h2 id="t-${edicao.modo}">${titulo}</h2>
        <p class="data">${escaparHtml(edicao.data_br)}, publicado em ${escaparHtml(quandoSP(edicao.publicado_em))}</p>
        ${alerta ? `<p class="alerta">${escaparHtml(alerta)}</p>` : ''}
        <div class="botoes">
          <button type="button" class="principal" data-acao="copiar" data-modo="${edicao.modo}">Copiar texto</button>
          <button type="button" data-acao="baixar" data-modo="${edicao.modo}">Baixar imagem</button>
          <button type="button" data-acao="enviar" data-modo="${edicao.modo}" ${compartilhar ? '' : 'hidden'}>Enviar imagem</button>
        </div>
        <div class="previa">
          <div>
            <p class="rotulo-previa">Texto</p>
            <div class="texto">${whatsappParaHtml(edicao.mensagem)}</div>
          </div>
          <div class="imagem">
            <p class="rotulo-previa">Imagem</p>
            <img id="img-${edicao.modo}" alt="Imagem do ${edicao.modo === 'abertura' ? 'morning call de abertura' : 'fechamento do mercado'} de ${escaparHtml(edicao.data_br)}">
          </div>
        </div>
      </section>`;
  }

  async function renderizar(ultimo) {
    const edicoes = ordenarEdicoes(ultimo);
    if (!edicoes.length) {
      conteudo.innerHTML = '<p class="vazio">Ainda não há morning call publicado.</p>';
      return;
    }
    const hoje = hojeSP();
    const compartilhar = podeCompartilharArquivo();
    for (const m of Object.keys(estado.imagens)) URL.revokeObjectURL(estado.imagens[m].url);
    estado.edicoes = {};
    estado.imagens = {};
    conteudo.innerHTML = edicoes.map((e) => htmlEdicao(e, hoje, compartilhar)).join('');
    for (const e of edicoes) {
      estado.edicoes[e.modo] = e;
      const img = await desenhar(e);
      estado.imagens[e.modo] = img;
      document.getElementById(`img-${e.modo}`).src = img.url;
    }
    rodapePagina.textContent =
      `Atualizado em ${quandoSP(ultimo.atualizado_em)}. A página confere se há texto novo a cada 5 minutos. ` +
      'Conteúdo informativo, não é recomendação de investimento.';
  }

  async function carregar() {
    let ultimo;
    try {
      const r = await fetch(`ultimo.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      ultimo = await r.json();
    } catch (e) {
      if (estado.carimbo === null) {
        conteudo.innerHTML = '<p class="vazio">Não foi possível carregar o morning call agora. Tente de novo em alguns minutos.</p>';
      }
      return;
    }
    if (ultimo.atualizado_em === estado.carimbo) return;
    const primeira = estado.carimbo === null;
    estado.carimbo = ultimo.atualizado_em;
    await renderizar(ultimo);
    if (!primeira) toast('Chegou um morning call novo.');
  }

  conteudo.addEventListener('click', async (ev) => {
    const botao = ev.target.closest('button[data-acao]');
    if (!botao) return;
    const edicao = estado.edicoes[botao.dataset.modo];
    const imagem = estado.imagens[botao.dataset.modo];
    if (!edicao) return;

    if (botao.dataset.acao === 'copiar') {
      const ok = await copiarTexto(edicao.mensagem);
      toast(ok ? 'Texto copiado. Agora é só colar no WhatsApp.' : 'Não deu para copiar. Toque e segure no texto para copiar.');
    } else if (botao.dataset.acao === 'baixar' && imagem) {
      const a = document.createElement('a');
      a.href = imagem.url;
      a.download = nomeArquivo(edicao);
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('Imagem baixada.');
    } else if (botao.dataset.acao === 'enviar' && imagem) {
      const arquivo = new File([imagem.blob], nomeArquivo(edicao), { type: 'image/png' });
      try {
        await navigator.share({ files: [arquivo], title: 'Morning Call Teddy' });
      } catch (e) {
        if (e && e.name !== 'AbortError') toast('Não deu para enviar. Use Baixar imagem.');
      }
    }
  });

  carregar();
  setInterval(carregar, INTERVALO_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) carregar();
  });
})();
