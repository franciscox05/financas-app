# Vídeo de pitch da Stingy (48 s)

Montado em [Remotion](https://www.remotion.dev/) a partir de capturas reais da app (tema escuro, o que usamos), feitas com Playwright em duas contas demo com dados fictícios: a Sofia (protagonista) e a Rita, uma amiga **ligada** à Sofia.

História: "Forreta? Com orgulho" → sushi dividido por igual → a Rita recebe a notificação e aceita → "Devolveu-me" mostra o que fica pago → uma compra dividida em partes → amigos, balanço, património, modo privacidade, claro ou escuro → Stingy.

Visual: azul-marinho `#001260` e azul da moeda `#2f6bff` (ícone da app); o mascote usa os traços de `../src/components/mascotPaths.js`, animados por camadas.

## Demonstração passo a passo

`npm run capture:demo` (com o servidor da app a correr; escreve nas contas demo) e depois
`npm run render:demo`. Saem `out/stingy-demo-9x16.mp4` e `out/stingy-demo-16x9.mp4`.

## "O talão" (30 s, 60 fps)

Outro pitch, com outra ideia: a conta do jantar em papel, sobre uma mesa azul. Código em `src/talao/` (tempos e textos em `timeline.ts`, papel e câmara em `world.ts`, desenho em `textures.ts`). Desenho e razões em `../docs/superpowers/specs/2026-12-23-video-talao-design.md`.

```bash
# Usa as capturas de `npm run capture` e mais uma, que não escreve na BD (app a correr na porta 5199):
node capture-talao.mjs
# Música e efeitos -> public/music/talao.wav (precisa do SFX Kit em ~/Documents/sfx-kit ou em SFX_KIT):
node talao-audio.mjs
SCALE=1 GL=angle node render-chunks.mjs TalaoVertical stingy-talao-9x16 1080:1920
SCALE=1 GL=angle node render-chunks.mjs Talao stingy-talao-16x9 1920:1080
```

### Com narração

Grava uma fala por ficheiro, em `public/voz/talao/` (fora do git), e corre `node talao-voz.mjs`. Não renderiza outra vez: só refaz o som, com a música a baixar enquanto se fala. Saem `out/stingy-talao-voz-9x16.mp4` e `-16x9`.

| Ficheiro | Texto | Tempo máximo |
| --- | --- | --- |
| 1a.wav | Jantar para quatro. | 1,3 s |
| 1b.wav | Pagaste tu. | 1,5 s |
| 2.wav | Quinze euros a cada um. | 1,6 s |
| 3.wav | A Rita confirma no telemóvel dela. | 3 s |
| 4a.wav | O Miguel devolveu. | 2 s |
| 4b.wav | Estão quites. | 2 s |
| 5a.wav | E o mês inteiro, | 2,5 s |
| 5b.wav | somado. | 1,5 s |
| 6a.wav | Stingy. | 1 s |
| 6b.wav | Contas certas entre amigos. | 2,2 s |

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

# Depois de mexer na câmara (CAMERA/ORBIT) ou nos toques: todos ficam à vista?
npm run check:camera

# Neste PC (pouca RAM): render em blocos de 240 fotogramas, som à parte, e master.
node render-chunks.mjs PitchVertical stingy-tiktok-9x16 1080:1920
node render-chunks.mjs Pitch stingy-16x9 1920:1080
node render-chunks.mjs DemoVertical stingy-demo-9x16 1080:1920
node render-chunks.mjs Demo stingy-demo-16x9 1920:1080
```

O seed põe o sushi "ontem" e o café "hoje" (relativos à data em que corre); o resto está em dezembro de 2026. Capturar noutro mês obriga a mexer nessas datas.

O render é feito ao dobro da resolução e o `master.mjs` reduz para 1080p (lanczos), normaliza o som para cerca de -14 LUFS e grava H.264 High, yuv420p, BT.709. Precisa de **ffmpeg** no PATH.

Som: efeitos e faixa (120 BPM, drop aos 4 s) sintetizados por `sfx-gen.mjs`, sem direitos de autor. Outra música: `--props='{"music":"musica.mp3"}'` (ficheiro em `public/`).

## Onde mexer

- `src/timeline.ts`: cenas, textos, troca de ecrãs, toques, contornos, câmara, ângulos 3D, efeitos sonoros. Cada chave da câmara escolhe a curva com que chega (`ease`): cada cena tem um movimento seu, para não repetir sempre o mesmo aproximar e afastar.
- `src/Tap.tsx`: o toque (contorno fino com a forma do botão, sem o tapar), usado no pitch e no demo.
- `src/marks.json`: posições dos botões, gerado pela captura (os toques e contornos leem daqui).
- `src/Pitch.tsx` (arranque, legendas, fecho), `src/Phone.tsx` (telemóvel), `src/Mascot.tsx`.
- O seed usa datas de dezembro de 2026 (o João e o Miguel têm de estar em atraso).

## Publicar no TikTok / Reels

Enviar o ficheiro `stingy-tiktok-9x16.mp4` (não a versão `-discord`) e ligar "carregar em alta qualidade" nas definições de publicação.
