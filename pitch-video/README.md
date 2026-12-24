# Vídeo de pitch da Stingy (48 s)

Montado em [Remotion](https://www.remotion.dev/) a partir de capturas reais da app (tema escuro, o que usamos), feitas com Playwright em duas contas demo com dados fictícios: a Sofia (protagonista) e a Rita, uma amiga **ligada** à Sofia.

História: "Forreta? Com orgulho" → sushi dividido por igual → a Rita recebe a notificação e aceita → "Devolveu-me" mostra o que fica pago → uma compra dividida em partes → amigos, balanço, património, modo privacidade, claro ou escuro → Stingy.

Visual: azul-marinho `#001260` e azul da moeda `#2f6bff` (ícone da app); o mascote usa os traços de `../src/components/mascotPaths.js`, animados por camadas.

## Demonstração passo a passo

85 s, 60 fps, com narração. `npm run capture:demo` (com o servidor da app a correr; escreve nas contas demo) e depois:

```bash
npm run check:demo     # nenhum toque fora de vista
node demo-audio.mjs
SCALE=1 GL=angle node render-chunks.mjs DemoVertical demo/sem-voz/stingy-demo-9x16 1080:1920
SCALE=1 GL=angle node render-chunks.mjs Demo demo/sem-voz/stingy-demo-16x9 1920:1080
node voz.mjs demo
```

O telemóvel é maior do que o quadro e desliza até ao toque seguinte. As passagens entre ecrãs (empurrar, rolar, folha) estão em `MOVES` e o ponto para onde olhar em `LOOK`, em `src/Demo.tsx`. Se os tempos das capturas mudarem, acertar `VOICE` em `src/demo/timeline.ts`.

## "Segue a moeda" (41 s, 60 fps)

O pitch narrado, sem cortes nem telemóvel: a moeda foge ao guaxinim, atravessa a app (registo, dividir, limite, mês, património, esconder valores, claro e escuro) e volta-lhe às mãos. Código em `src/moeda/`: o mapa e o caminho da moeda em `Moeda.tsx` (`STOPS`, `pathOf`), os tempos em `timeline.ts`. Usa capturas dos outros vídeos.

```bash
npm run check:moeda    # a câmara nunca perde a moeda
node moeda-audio.mjs
SCALE=1 GL=angle node render-chunks.mjs MoedaVertical moeda/sem-voz/stingy-moeda-9x16 1080:1920
SCALE=1 GL=angle node render-chunks.mjs Moeda moeda/sem-voz/stingy-moeda-16x9 1920:1080
node voz.mjs moeda
```

## "O talão" (30 s, 60 fps)

Outro pitch, com outra ideia: a conta do jantar em papel, sobre uma mesa azul. Código em `src/talao/` (tempos e textos em `timeline.ts`, papel e câmara em `world.ts`, desenho em `textures.ts`). Desenho e razões em `../docs/superpowers/specs/2026-12-23-video-talao-design.md`.

```bash
# Ecrãs, sem escrever na BD (app a correr na porta 5199):
node capture-duas.mjs && node capture-talao.mjs
# Música e efeitos -> public/music/talao.wav (precisa do SFX Kit em ~/Documents/sfx-kit ou em SFX_KIT):
node talao-audio.mjs
SCALE=1 GL=angle node render-chunks.mjs TalaoVertical talao/sem-voz/stingy-talao-9x16 1080:1920
SCALE=1 GL=angle node render-chunks.mjs Talao talao/sem-voz/stingy-talao-16x9 1920:1080
```

### Com narração

É a voz que manda na animação. A gravação é uma só, em `public/voz/talao/narracao.wav` (fora do git), e `VOICE`, em `src/talao/timeline.ts`, diz onde começa e acaba cada frase na gravação e em que segundo do vídeo entra. `say(segundo da gravação)` dá o fotograma em que essa palavra se ouve: os talões, os carimbos, o toque e os títulos usam-no, por isso mudar uma frase de sítio leva a imagem e os efeitos atrás.

```bash
node talao-audio.mjs   # depois os dois renders, como acima
node voz.mjs talao     # out/talao/stingy-talao-voz-9x16.mp4 e -16x9
```

A música fica sempre no mesmo volume baixo, com ou sem voz; os efeitos descem quando se fala. O script mostra a diferença para a voz, em dB, frase a frase.

Voz: Gemini 3.8 Flash TTS no Google AI Studio (escalão gratuito), voz Fola. Estilo: "Português europeu de Portugal, sotaque nativo de Lisboa (nunca brasileiro). Mulher jovem, voz clara e luminosa, tom médio-alto, sempre igual do princípio ao fim. Conta uma história curta a um amigo, com calma e confiança. Expressiva e cúmplice, com um sorriso muito leve, sem rir e sem gargalhadas. Entoação viva e natural, dicção clara, ritmo tranquilo. Pausa nítida de um segundo entre cada linha." O texto está nos comentários de `VOICE`. Cada gravação sai diferente: com uma nova é preciso medir outra vez os segundos.

## "Para onde foi o ordenado?" (29 s, 60 fps)

O segundo vídeo de papel, sobre as funcionalidades e sem amigos: o ordenado e os gastos saem da impressora, um café entra no Registo, a renda lança-se com um toque, o limite, a pesquisa em todo o histórico e o mês arrumado por categoria. Código em `src/ordenado/`; a mesa, o papel, os cartões e o carimbo são os do talão (`src/talao/stage.ts` e `Paper.tsx`).

O mês é inventado e está num só sítio (`src/ordenado/mes.ts`): é o que se imprime no talão e o que a app mostra nas capturas, para as contas baterem certo.

```bash
node capture-ordenado.mjs  # troca as leituras no browser e bloqueia as escritas desde antes do login
node ordenado-audio.mjs
SCALE=1 GL=angle node render-chunks.mjs OrdenadoVertical ordenado/sem-voz/stingy-ordenado-9x16 1080:1920
SCALE=1 GL=angle node render-chunks.mjs Ordenado ordenado/sem-voz/stingy-ordenado-16x9 1920:1080
node voz.mjs ordenado
```

## "Duas versões" (30 s) e a série "Tens um amigo assim"

Vídeos planos, sem 3D, com a mesma voz e a mesma regra de `VOICE` e `say()` do talão. As peças comuns (texto, telemóvel, toque, fecho) estão em `src/partes.tsx` e o motor de som em `som.mjs`; cada vídeo só tem os seus tempos, a sua imagem e a sua partitura.

- **Duas versões** (`src/duas/`, 9:16 e 16:9): o ecrã partido em dois. A Sofia diz 45 €, a Rita diz 15 €; cada uma esqueceu-se de um movimento e a app mostra 30 € às duas.
- **Episódio 1, "depois dou-te"** (`src/depois/`, 19 s, só 9:16): a conversa enche-se de "depois" até a app mandar o lembrete. O texto é o que a app escreve (`../src/lib/contactMessage.js`).
- **Episódio 2, "nunca tem trocos"** (`src/trocos/`, 18 s, só 9:16): cinco cafés empilham-se do teu lado e zero do dele; a app soma 5 €.
- **Episódio 3, "só bebe água"** (`src/agua/`, 18 s, só 9:16): 72 € por igual dão 18 € a quem pediu água; em partes, paga 2 €.

Os episódios partilham a moldura (`src/episodio.tsx`: fundo, pergunta de abertura, fecho) e a batida (`groove` e `ending` em `som.mjs`).

```bash
node capture-duas.mjs  # ecrãs da Sofia e da Rita; não escreve na BD (app na porta 5199)
node duas-audio.mjs
SCALE=1 GL=angle node render-chunks.mjs DuasVertical duas/sem-voz/stingy-duas-9x16 1080:1920
SCALE=1 GL=angle node render-chunks.mjs Duas duas/sem-voz/stingy-duas-16x9 1920:1080
node voz.mjs duas

node depois-audio.mjs  # ecrãs do Miguel: capture-talao.mjs
SCALE=1 GL=angle node render-chunks.mjs Depois depois/sem-voz/stingy-depois-9x16 1080:1920
node voz.mjs depois

node capture-serie.mjs # ecrãs dos episódios 2 e 3; não escreve na BD (app na porta 5199)
node trocos-audio.mjs && node agua-audio.mjs
SCALE=1 GL=angle node render-chunks.mjs Trocos trocos/sem-voz/stingy-trocos-9x16 1080:1920
SCALE=1 GL=angle node render-chunks.mjs Agua agua/sem-voz/stingy-agua-9x16 1080:1920
node voz.mjs trocos && node voz.mjs agua
```

## Onde ficam os vídeos

Uma pasta por vídeo em `out/` (fora do git), com os ficheiros prontos a publicar. Dentro de cada uma, `leve/` tem as cópias pequenas para o Discord e o WhatsApp, e `sem-voz/` a imagem com música e sem narração, que o `voz.mjs` usa.

## Gerar o vídeo

```bash
npm install            # na raiz e em pitch-video

# 1. Repor as contas demo: correr seed-demo.sql no SQL Editor do Supabase (apaga e recria
#    só as duas contas demo). Credenciais em .env.demo (DEMO_EMAIL, DEMO_PASSWORD).
# 2. Capturas, com a app a correr (npx vite --port 5199 na raiz):
npm run capture        # NO_ACCEPT=1 para não aceitar o sushi do lado da Rita

npm run studio             # pré-visualizar ao vivo
npm run render:vertical    # out/pitch-48s/stingy-tiktok-9x16.mp4
npm run render             # out/pitch-48s/stingy-16x9.mp4

# Folha de fotogramas para rever o desenho sem renderizar tudo:
node stills.mjs PitchVertical out/folha.png 0 5 12 20 25 36
node stills.mjs OrdenadoVertical out/folha.png 0-29/0.5   # um intervalo: uma só página, muito mais rápido nos vídeos 3D

# Depois de mexer na câmara (CAMERA/ORBIT) ou nos toques: todos ficam à vista?
npm run check:camera

# Neste PC (pouca RAM): render em blocos de 240 fotogramas, som à parte, e master.
node render-chunks.mjs PitchVertical pitch-48s/stingy-tiktok-9x16 1080:1920
node render-chunks.mjs Pitch pitch-48s/stingy-16x9 1920:1080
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
