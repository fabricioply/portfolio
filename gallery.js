import { ink } from './ink.js';
import { vexLab } from './vexlab.js';

const projects = [
  {
    id: 'zestalo', name: 'Zestalo', type: 'Aplicativo de coquetelaria', color: '#df8718',
    text: 'O que dá para preparar com o que já tem em casa? O Meu Bar cruza seus ingredientes com o catálogo de receitas. Dá para escanear rótulos, ajustar as porções e acompanhar o preparo passo a passo.',
    stack: 'React · TypeScript · Capacitor · Rust · PostgreSQL', url: 'https://zestalo.com.br/', mobile: true
  },
  {
    id: 'games', name: 'Swipie Games', type: 'Jogos em grupo', color: '#3758ff',
    text: 'Quando cada amigo quer jogar uma coisa, o grupo pode filtrar o catálogo por plataforma e modo cooperativo, entrar em uma sala com código e votar ao vivo. O app também cruza as escolhas de cada jogador.',
    stack: 'iPhone · Steam · Xbox · PlayStation', url: 'https://apps.apple.com/br/app/swipie-games/id6838927574', mobile: true
  },
  {
    id: 'swipie', name: 'Swipie', type: 'Filmes e séries', color: '#999fff',
    text: 'Criei o Swipie para resolver a indecisão na hora do filme. Cada pessoa desliza as opções no próprio celular e o app avisa quando o grupo inteiro curte o mesmo título. Levei o produto da primeira versão até as lojas de Android e iOS.',
    stack: 'React · Node.js · Socket.io · Capacitor · MongoDB', url: 'https://swipie.com.br/'
  },
  {
    id: 'mgc', name: 'MGC Representações', type: 'Site e catálogo industrial', color: '#ff681c',
    text: 'Um cliente pode saber qual problema precisa resolver sem conhecer o nome do equipamento. O assistente da MGC guia essa escolha por necessidade e leva ao catálogo de marcas e ao atendimento técnico.',
    stack: 'Astro · Catálogo responsivo · Assistente de produtos', url: 'https://mgcrepresentacoes.com.br/'
  },
  {
    id: 'planilha', name: 'Gestão de serviços', type: 'Sistema de gestão', color: '#6146fc',
    text: 'Transformei o controle em planilha em um sistema que reúne clientes, serviços e faturamento. O painel acompanha o mês e gera relatórios para o fechamento. A captura mostra dados fictícios.',
    stack: 'Aplicação web · Dashboard · Relatórios'
  },
  {
    id: 'swipietv', name: 'SwipieTV', type: 'TV e painel para operadoras', color: '#9a43f4',
    text: 'A pessoa entra por QR code e escolhe um perfil sem digitar senha pelo controle remoto. A operadora gerencia os assinantes no painel e conecta a própria fonte de conteúdo.',
    stack: 'Samsung Tizen · Android · Windows', url: 'https://tv.swipie.com.br/'
  },
  {
    id: 'jsinteriores', name: 'JS Interiores', type: 'Portfólio de interiores', color: '#968263',
    text: 'Para a designer Juliette Schurgers, a navegação acompanha o processo de criação. Os traços dos desenhos dão lugar às cores e texturas dos ambientes, com galerias para explorar cada projeto.',
    stack: 'HTML · CSS · JavaScript · Motion design', url: 'https://interioresjs.com.br/'
  }
];

function cover(project) {
  return project.id === 'mgc' ? 'mgc.webp' : 'work/' + project.id + '.webp';
}

function gallery() {
  const find = selector => document.querySelector(selector);
  const reel = find('.reel');
  const viewer = find('#viewer');
  const sheet = find('.sheet');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const count = projects.length;
  const wrap = i => (i + count) % count;
  const title = find('.work-title');
  const navButton = find('.compact');
  const art = ink(find('.exhibit'), reduced, () => select(current+1+Math.floor(Math.random()*(count-1))), fling => {
    launch = fling;
    location.hash = 'vex';
  });
  const sections = new Map();
  for (const id of ['trajetoria','contato','projetos']) {
    const section = find('#' + id);
    sections.set(id,section);
    section.remove();
  }
  const about = sections.get('trajetoria');
  const lab = sections.get('projetos');

  let current = 0;
  let playground = null;
  // A Vex flung from any page lands on his own page still flying.
  let launch = null;
  let press = null;
  let dragged = false;
  const cards = projects.map((project,i) => {
    const card = document.createElement('button');
    card.className = 'work';
    card.setAttribute('aria-label',project.name);
    card.innerHTML = '<img draggable="false" alt="" src="'+cover(project)+'">';
    card.onclick = event => {
      if (dragged && event.detail) return;
      if (i === current) location.hash = project.id;
      else select(i);
    };
    reel.append(card);
    const tick = document.createElement('button');
    tick.setAttribute('aria-label',project.name);
    tick.onclick = () => select(i);
    find('.ticks').append(tick);
    return card;
  });

  function select(index, animate = true) {
    const old = current;
    current = wrap(index);
    const project = projects[current];
    find('#gallery').style.setProperty('--hue',project.color);
    cards.forEach((card,i) => {
      const middle = Math.floor(count/2);
      const pos = wrap(i-current+middle)-middle;
      const depth = Math.abs(pos);
      card.style.setProperty('--position',pos);
      card.style.setProperty('--depth',depth);
      card.style.zIndex = 5-depth;
      card.toggleAttribute('data-selected',depth === 0);
      card.inert = depth > 1;
      find('.ticks').children[i].toggleAttribute('aria-current',depth === 0);
    });
    title.href = '#' + project.id;
    title.textContent = project.name;
    find('.caption p').textContent = project.type;
    if (animate && !reduced.matches && old !== current) {
      const direction = wrap(current-old) <= count/2 ? 1 : -1;
      art.throwInk(direction,project.color);
      find('.caption div').animate([
        {opacity:0,transform:'translateY(16px)',filter:'blur(6px)'},
        {opacity:1,transform:'none',filter:'blur(0)'}
      ],{duration:470,easing:'cubic-bezier(.16,1,.3,1)'});
    }
  }
  select(0,false);
  find('.previous').onclick = () => select(current-1);
  find('.next').onclick = () => select(current+1);
  reel.onpointerdown = event => {
    if (!event.isPrimary || event.target.closest('.sprite')) return;
    dragged = false;
    press = event.clientX;
    event.target.setPointerCapture(event.pointerId);
  };
  reel.onpointermove = event => {
    if (press === null || !event.isPrimary) return;
    const delta = event.clientX-press;
    if (Math.abs(delta)>6) dragged = true;
    if (!reduced.matches) reel.style.translate = delta*.48+'px';
  };
  reel.onpointerup = event => {
    if (press === null) return;
    const delta = event.clientX-press;
    reel.style.translate = '';
    if (Math.abs(delta)>40) select(current-Math.sign(delta));
    press = null;
  };
  reel.onpointercancel = () => { press = null; reel.style.translate = ''; };
  let lastWheel = 0;
  reel.addEventListener('wheel',event => {
    const delta = Math.abs(event.deltaX)>Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (event.ctrlKey || Math.abs(delta)<8) return;
    event.preventDefault();
    if (performance.now()-lastWheel>480) {
      select(current+Math.sign(delta));
      lastWheel = performance.now();
    }
  },{passive:false});
  document.addEventListener('keydown',event => {
    if (viewer.open) return;
    if (event.key === 'ArrowRight') select(current+1);
    if (event.key === 'ArrowLeft') select(current-1);
    if (event.key === 'Escape') closeMenus();
  });
  function closeMenus() {
    navButton.setAttribute('aria-expanded','false');
  }
  navButton.onclick = () => {
    const open = navButton.getAttribute('aria-expanded') === 'true';
    navButton.setAttribute('aria-expanded',String(!open));
  };
  document.addEventListener('click',event => {
    if (!event.target.closest('.compact')) closeMenus();
  });

  function screenshots(project,preview) {
    preview.classList.add('screens');
    const controls = document.createElement('div');
    controls.className = 'screen-controls';
    for (let i=0;i<3;i++) {
      const img = new Image();
      img.src = 'work/'+project.id+'-'+i+'.webp';
      img.alt = project.name+' — tela '+(i+1);
      preview.append(img);
      const button = document.createElement('button');
      button.setAttribute('aria-label','Tela '+(i+1));
      button.onclick = () => preview.scrollTo({left:i*preview.clientWidth,behavior:reduced.matches?'instant':'smooth'});
      controls.append(button);
    }
    function mark() {
      const index = Math.round(preview.scrollLeft/preview.clientWidth);
      Array.from(controls.children).forEach((button,i)=>button.toggleAttribute('aria-current',i===index));
    }
    preview.after(controls);
    preview.addEventListener('scroll',mark,{passive:true});
    mark();
  }

  function detail(project) {
    const visit = project.url ? '<a class="out" target="_blank" rel="noopener" href="'+project.url+'">'+
      (project.id==='games' ? 'App Store' : 'Abrir projeto')+'</a>' : '';
    sheet.innerHTML = `<article class="case">
      <div><h2>${project.name}</h2><p>${project.text}</p><small>${project.stack}</small>${visit}</div>
      <div class="preview"></div>
    </article>`;
    const preview = sheet.querySelector('.preview');
    if (project.mobile) {
      screenshots(project,preview);
    } else {
      const image = new Image();
      image.src = cover(project);
      image.alt = 'Captura de tela de ' + project.name;
      preview.append(image);
    }
  }

  function renderScreen() {
    const id = location.hash === '#hardware' ? 'laboratorio' : location.hash.slice(1).replace(/^demo-/, '');
    if (id === 'experiencia') {
      if (!viewer.open || !sheet.contains(about)) {
        sheet.replaceChildren(about);
        if (!viewer.open) viewer.showModal();
      }
      find('#experiencia').scrollIntoView({behavior: reduced.matches ? 'instant' : 'smooth'});
      return;
    }
    const index = projects.findIndex(p=>p.id===id);
    closeMenus();
    playground?.destroy();
    playground = null;
    sheet.replaceChildren();
    if (index !== -1) {
      select(index,false);
      detail(projects[index]);
    } else if (id === 'catalogo' || id === 'projetos') {
      sheet.innerHTML = '<div class="catalog">'+projects.map(p=>
        '<a href="#'+p.id+'"><img src="'+cover(p)+'" alt=""><span>'+p.name+'</span><small>'+p.type+'</small></a>').join('')+'</div>';
    } else if (id === 'vex') {
      playground = vexLab(reduced);
      sheet.append(playground.root);
    } else if (id === 'laboratorio') {
      sheet.innerHTML = '<a class="vex-door" href="#vex">Interaja com o Vex <small>Estique, arraste e arremesse a gota de tinta que mora neste site.</small></a>';
      sheet.append(lab);
    } else if (sections.has(id)) {
      sheet.append(sections.get(id));
    } else {
      viewer.close();
      return;
    }
    if (!viewer.open) {
      viewer.showModal();
      // Focus the page itself, not its first button, so no ring appears on "Voltar".
      viewer.focus({preventScroll:true});
    }
    viewer.scrollTop = 0;
    // Started once the dialog is open, so the page has a size to place the Vex in.
    playground?.start(launch);
    launch = null;

  }
  // Each in-site screen remembers how deep it is, so "Voltar" never leaves the site.
  const depth = () => history.state?.depth ?? 0;
  if (history.state?.depth === undefined) history.replaceState({depth:0},'');
  let lastDepth = depth();
  find('.back').onclick = () => {
    if (depth() > 0) history.back();
    else location.hash = 'hero';
  };
  find('.close').onclick = () => { location.hash = 'hero'; };
  viewer.oncancel = event => { event.preventDefault(); location.hash = 'hero'; };
  window.addEventListener('hashchange', () => {
    if (history.state?.depth === undefined) history.replaceState({depth:lastDepth+1},'');
    lastDepth = depth();
    const samePage = sheet.contains(about) && ['#experiencia','#trajetoria'].includes(location.hash);
    if (samePage) {
      const target = location.hash === '#experiencia' ? find('#experiencia').offsetTop-85 : 0;
      viewer.scrollTo({top:target,behavior:reduced.matches ? 'instant' : 'smooth'});
      return;
    }
    // A throw skips the ink curtain: the Vex is already in the air and simply keeps going.
    if (launch && location.hash === '#vex') {
      renderScreen();
      art.arrive();
      return;
    }
    art.changeScreen(renderScreen);
  });
  renderScreen();
  art.arrive();
}

gallery();
