# Portfólio — Fabricio Galvão

Portfólio pessoal publicado em https://fabricioply.github.io/portfolio/. A versão atual se chama **Nanquim**: uma galeria clara, em preto e branco, habitada pelo **Vex**, uma gota de tinta com olhos que reage a tudo o que a pessoa faz.

## Stack

- HTML, CSS e JavaScript puros, com módulos ES nativos. Não tem build nem dependências.
- Canvas 2D para o Vex, a tinta e as transições.
- Web Audio para os sons, gerados na hora, sem arquivos de áudio.
- DeviceOrientation, DeviceMotion e Vibration no celular.
- Fonte DM Sans servida localmente (`fonts/dm.woff2`). Os ícones de tecnologia vêm do Devicon via CDN.
- Deploy pelo GitHub Pages: cada push na `main` publica o site.

## Rodar localmente

Os módulos ES não abrem via `file://`, então sirva a pasta com qualquer servidor estático:

```bash
python3 -m http.server 4175
```

Depois, abra http://localhost:4175/.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `index.html` | A estrutura: a galeria (`#gallery`), o diálogo das páginas internas (`#viewer`) e as seções que ele exibe (`#projetos`, `#trajetoria`, `#contato`). |
| `style.css` | A base: tipografia, cores e as seções de conteúdo (Sobre, Experimentos, Contato). |
| `gallery.css` | A galeria, o cabeçalho, o diálogo, o Vex, a cortina de tinta e a página do Vex. |
| `gallery.js` | O ponto de entrada: a lista de projetos, o carrossel, as rotas por hash, o botão "Voltar" e a ligação com o Vex. |
| `ink.js` | O Vex fora da página dele: o desenho do mascote, o Vex do hero, o companheiro que anda pelas páginas, o arremesso e a transição de tinta entre telas. |
| `burst.js` | Os cinco toques no Vex: ele explode e espalha tinta pela tela. |
| `vexlab.js` | "Interaja com o Vex": a página de corpo mole em tela cheia. |
| `slime.js` | Os sons molhados, sintetizados com Web Audio. |
| `work/`, `mgc.webp` | As capturas dos projetos e a foto do Sobre. |
| `favicon.png` | O Vex como ícone. |
| `bugshooter.html` | O jogo antigo do Laboratório. Nenhuma página aponta mais para ele. |

## Rotas

Toda a navegação é feita por hash. A galeria fica sempre por baixo, e as páginas internas abrem no `<dialog id="viewer">`.

| Hash | Tela |
|---|---|
| `#hero` (ou vazio) | A galeria de projetos, com o Vex. |
| `#catalogo` / `#projetos` | Todos os projetos em grade. |
| `#zestalo`, `#games`, `#swipie`, `#mgc`, `#planilha`, `#swipietv`, `#jsinteriores` | Os detalhes de um projeto. |
| `#trajetoria` / `#experiencia` | O Sobre, com a trajetória profissional. |
| `#laboratorio` | Os experimentos, mais a porta para a página do Vex. |
| `#vex` | Interaja com o Vex, em tela cheia. |
| `#contato` | Os contatos. |

Cada entrada no histórico guarda a sua profundidade (`history.state.depth`). Assim, o "Voltar" volta uma tela dentro do site e, na primeira tela, leva para a galeria em vez de sair do site.

## O Vex

O mascote aparece em três formas, mas nunca há dois Vex na tela ao mesmo tempo.

**No hero (`ink.js`, `ink()`).** Ele fica sobre o projeto em destaque. O corpo é um contorno de Bézier que ondula o tempo todo (`liquidBody`). Ao trocar de projeto ele dá um pulo com antecipação, um arco, rotação e a barriga arredondada no ar, e no pouso balança com amortecimento. Um toque sorteia outro projeto. Cinco toques seguidos fazem ele explodir (`burst.js`).

**Nas páginas internas (`companion()`).** Ele anda e pula entre os elementos da página: cards, títulos, a trajetória. Os pulos seguem uma parábola, e cada pouso deixa respingos e pegadas.

**Na transição (`inkTransition()`).** Ao trocar de tela, a tinta sai do Vex e cobre a página. O próprio Vex atravessa por baixo da cortina até o lugar dele na tela nova, e a tinta volta para dentro dele. Os olhos deslizam até a nova posição, sem teleporte.

**O arremesso (`flingable()`).** Na galeria ou em qualquer página, dá para arrastar o Vex e soltá-lo com força. Ele então segue voando direto para a página `#vex`, saindo do ponto e com a velocidade em que foi solto.

## Interaja com o Vex (`vexlab.js`)

A página ocupa a tela inteira, e as bordas da janela são as paredes. O único botão é "Limpar a tinta".

**O que dá para fazer**

- Puxar os olhos, as gotinhas, os pés ou qualquer borda para esticar. No celular dá para usar dois dedos ao mesmo tempo, e ele fica pendurado entre eles.
- Arrastar e arremessar. Ele quica, gira e deixa respingos onde bate.
- Tocar cinco vezes seguidas para ele explodir em gotas, que depois voltam e se juntam de novo.
- No celular: inclinar o aparelho muda a direção da gravidade, e chacoalhar joga o Vex pela tela. Muito giro ou chacoalho deixa ele tonto, com as pupilas rodando. As batidas vibram o aparelho.

**Como a física funciona**

O corpo é um anel de 32 pontos resolvido com dinâmica baseada em posição. A cada subpasso, quatro por quadro, acontece o seguinte:

1. Os pontos se movem livres, sob gravidade e sob o chacoalho do celular.
2. Restrições levam os pontos de volta à forma de repouso. Essa forma pode girar, e se ajusta à rotação medida dos próprios pontos.
3. Outras restrições preservam a área, impedem o corpo de se dobrar e mantêm os pontos dentro da tela.
4. A velocidade passa a ser o quanto cada ponto realmente andou.

Como a velocidade vem do deslocamento real, chacoalhar ou bater não acumulam energia.

O resto do comportamento:

- **Forma viva.** A forma de repouso respira, o topo balança e as batidas disparam ondas que correm pelo contorno. Por isso ele parece líquido mesmo parado.
- **Esticar em voo.** No ar, ele se alonga na direção do movimento.
- **João-bobo.** Encostado numa superfície, ele se endireita com os pés para o lado da gravidade. No ar, só gira.
- **Paredes.** Só um impacto novo quica, e batidas fracas apenas pousam. Prensado contra a parede, ele achata um pouco, sem virar estilingue ao ser solto.
- **Atrito.** Um atrito interno apaga o balanço em cerca de um segundo, e o atrito estático impede que a respiração vire caminhada.

**Sons (`slime.js`)**

Cada som combina ruído filtrado, que dá o tapa e o respingo, com "bolhas" de seno cujo tom sobe rápido, que dão o molhado:

- `splat`: batida na parede, com volume proporcional à força.
- `drip`: gota pousando.
- `blop`: o toque, mais agudo a cada toque seguido.
- `squelch`: pegar o Vex.
- `stretch`: esticar.
- `snap`: soltar o que estava esticado.
- `burst`: a explosão.
- `merge`: as gotas se juntando de novo.

Os sons saem posicionados no estéreo conforme o lado da tela. O navegador só libera áudio, e no iOS os sensores de movimento, depois de um toque, então `askMotion()` / `wake()` são chamados em todo gesto.

## Acessibilidade

- Com `prefers-reduced-motion`, as animações grandes são reduzidas.
- O destaque azul de toque do mobile foi removido. O anel de foco continua aparecendo para quem navega pelo teclado (`:focus-visible`).
- O Vex tem `aria-label` nos pontos em que é interativo.
