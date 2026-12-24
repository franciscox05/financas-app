# Vídeo "O talão" (30 s, 9:16 e 16:9)

Escolhido a 23/12/2026 entre três conceitos (talão, um número, o cobrador). Não substitui os 8 vídeos aprovados.

**Ideia:** a conta do jantar é papel numa mesa azul-marinho vista de cima. Imprime-se, rasga-se em quatro partes, uma entra no telemóvel da Rita, as do Miguel levam carimbo, os talões do mês acabam no Balanço e a mascote desenrola o último.

**Público (assumido):** 18 a 25 anos, divide contas com amigos.

**Regras**
- Uma mesa, uma câmara: a câmara só viaja entre sítios, sem aproximar e afastar.
- App sempre plana e em modo escuro, com capturas verdadeiras e só dados das contas demo.
- Um fundo (`#001260`), um papel, um acento (`#2f6bff`, só no carimbo, no toque e na moeda).
- Bricolage Grotesque nos títulos, JetBrains Mono no papel (as duas OFL).
- 100 BPM, 60 fps: 1 batida = 36 fotogramas. A música só entra no primeiro rasgão (4,8 s).
- 16:9 é outra composição: o papel sai da direita para a esquerda e as partes são verticais.

**Contas que têm de bater:** 32,00 + 8,50 + 11,00 + 8,50 = 60,00; 60 / 4 = 15; 12,50 + 15,00 = 27,50 (dívida do Miguel); os talões do mês são os do `seed-demo.sql` e somam 725,43; com 15,00 do sushi (a parte da Sofia) e 15,00 do bilhete que o João pagou (compensado no dia 9) dá os 755,43 de gastos do Balanço, saldo +394,57. A parte pendente da Rita já não conta como gasto (`entryCounts`), por isso aceitar não muda o saldo.

**Motor:** Remotion + three.js (papel com luz e sombra a sério). Alternativas postas de lado: HyperFrames (nada a ganhar aqui) e papel em CSS (não dobra).

**Som:** faixa nova sintetizada, SFX Kit (CC0) e gravações CC0 do Freesound para a impressora e o rasgão (sintetizados soavam a erro digital). Revisto com o earshot.
