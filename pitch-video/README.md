# Vídeo de pitch da Stingy (48 s)

Montado em [Remotion](https://www.remotion.dev/) a partir de capturas reais da app (tema escuro, o que usamos), feitas com Playwright em duas contas demo com dados fictícios: a Sofia (protagonista) e a Rita, uma amiga **ligada** à Sofia.

História: "Forreta? Com orgulho" → sushi dividido por igual → a Rita recebe a notificação e aceita → "Devolveu-me" mostra o que fica pago → uma compra dividida em partes → amigos, balanço, património, modo privacidade, claro ou escuro → Stingy.

Visual: azul-marinho `#001260` e azul da moeda `#2f6bff` (ícone da app); o mascote usa os traços de `../src/components/mascotPaths.js`, animados por camadas.

## Demonstração passo a passo

`npm run capture:demo` (com o servidor da app a correr; escreve nas contas demo) e depois
`npm run render:demo`. Saem `out/stingy-demo-9x16.mp4` e `out/stingy-demo-16x9.mp4`.

## Gerar o vídeo

```bash
npm install            # na raiz e em pitch-video

# 1. Repor as contas demo: correr seed-demo.sql no SQL Editor do Supabase (apaga e recria
#    só as duas contas demo). Credenciais em .env.demo (DEMO_EMAIL, DEMO_PASSWORD).
# 2. Capturas, com a app a correr (npx vite --port 5199 na raiz):
npm run capture        # NO_ACCEPT=1 para não aceitar o sushi do lado da Rita

npm run studio             # pré-visualizar ao vivo
npm run render:vertical    # out/stingy-tiktok-9x16.mp4 (+ -discord, versão leve)
npm run render             # out/stingy-16x9.mp4 (+ -discord)

# Folha de fotogramas para rever o desenho sem renderizar tudo:
node stills.mjs PitchVertical out/folha.png 0 5 12 20 25 36
```

O render é feito ao dobro da resolução e o `master.mjs` reduz para 1080p (lanczos), normaliza o som para cerca de -14 LUFS e grava H.264 High, yuv420p, BT.709. Precisa de **ffmpeg** no PATH.

Som: efeitos e faixa (120 BPM, drop aos 4 s) sintetizados por `sfx-gen.mjs`, sem direitos de autor. Outra música: `--props='{"music":"musica.mp3"}'` (ficheiro em `public/`).

## Onde mexer

- `src/timeline.ts`: cenas, textos, troca de ecrãs, toques, contornos, câmara, ângulos 3D, efeitos sonoros.
- `src/marks.json`: posições dos botões, gerado pela captura (os toques e contornos leem daqui).
- `src/Pitch.tsx` (arranque, legendas, fecho), `src/Phone.tsx` (telemóvel), `src/Mascot.tsx`.
- O seed usa datas pensadas para 04/12/2026. Noutra data, ajustar o seed (o João e o Miguel têm de estar em atraso e o sushi ser de "ontem").

## Publicar no TikTok / Reels

Enviar o ficheiro `stingy-tiktok-9x16.mp4` (não a versão `-discord`) e ligar "carregar em alta qualidade" nas definições de publicação.
