const application = (
    name,
    website,
    code,
    features,
    equation,
    technology,
) => ({
    name,
    website,
    code: code ?? 'none',
    features,
    equation,
    technology: {
        'Not stated': { en: 'Not stated', ru: 'Не указано' },
        'JavaScript-style equation text': {
            en: 'JavaScript-style equation text',
            ru: 'Текст уравнения в стиле JavaScript',
        },
        'Four parameter sliders': {
            en: 'Four parameter sliders',
            ru: 'Четыре ползунка параметров',
        },
        'WebGPU notebook; editable code': {
            en: 'WebGPU notebook; editable code',
            ru: 'Ноутбук WebGPU; код можно менять',
        },
        'Windows, Matlab integration': {
            en: 'Windows, Matlab integration',
            ru: 'Windows, интеграция с Matlab',
        },
    }[technology] ?? { en: technology, ru: technology },
});

export const APPLICATION_GROUPS = [
    {
        id: 'browser',
        title: { en: 'In the browser', ru: 'Работают в браузере' },
        entries: [
            application('wglChAoS.P', 'glchaosWeb', null, {
                en: 'Browser version of glChAoS.P on WebGL 2, with a reduced feature set.',
                ru: 'Браузерная версия glChAoS.P на WebGL 2 с урезанными возможностями.',
            }, 'notStated', 'WebGL 2'),
            application('Phase Space', 'phaseSpace', 'phaseSpaceCode', {
                en: 'Shows 3D phase portraits and groups of points with nearby starting positions.',
                ru: 'Показывает 3D-фазовые портреты и наборы точек с близкими начальными положениями.',
            }, 'yes', 'JavaScript-style equation text'),
            application('flowfield', 'flowfield', 'flowfieldCode', {
                en: 'Runs up to one million particles on WebGPU, with nine systems, tails, and the full state in a link.',
                ru: 'До миллиона частиц на WebGPU, девять систем, хвосты и полное состояние в ссылке.',
            }, 'notStated', 'WebGPU'),
            application('Strange Attractor Lab', 'attractorLab', 'attractorLabCode', {
                en: 'Provides density maps, Lyapunov exponents, smooth parameter changes, and PNG output.',
                ru: 'Карты плотности, показатели Ляпунова, плавная смена параметров и вывод PNG.',
            }, 'no', 'Four parameter sliders'),
            application('Strange Attractors, Shashank Tomar', 'shashank', null, {
                en: 'Article with particles rendered in three.js and calculated on the GPU.',
                ru: 'Статья с частицами на three.js и расчётом на видеокарте.',
            }, 'notStated', 'three.js, GPU'),
            application('Strange Attractors in WebGPU, Ricky Reusser', 'reusser', null, {
                en: 'Explains a WebGPU notebook that calculates trajectories and draws their traces as lines.',
                ru: 'Разбор с кодом: расчёт на WebGPU и рисование следов линиями.',
            }, 'yes', 'WebGPU notebook; editable code'),
            application('Syntopia StrangeAttractors', 'syntopia', 'syntopiaCode', {
                en: 'Creates large images and exports geometry as STL or OBJ.',
                ru: 'Создаёт большие снимки и экспортирует геометрию в STL или OBJ.',
            }, 'notStated', 'Not stated'),
            application('Rusty Chaos Craftor', 'rusty', 'rustyCode', {
                en: 'Displays 2D, 3D, and 4D systems, maps, and fractals.',
                ru: 'Показывает системы 2D, 3D и 4D, отображения и фракталы.',
            }, 'notStated', 'Rust, WebAssembly'),
            application('strange-attractors-webgl, piellardj', 'piellard', null, {
                en: 'Displays fast two-dimensional attractors from maps rather than flows.',
                ru: 'Быстрые двумерные аттракторы-отображения, а не потоки.',
            }, 'notStated', 'Not stated'),
            application('Dynamic Mathematics', 'dynamicMath', null, {
                en: 'Educational page with 3D models and a literature list.',
                ru: 'Учебная страница с 3D-моделями и списком литературы.',
            }, 'notStated', 'Not stated'),
            application('WebGL 2.0 Models, Georgia Tech', 'ngl', null, {
                en: 'Runs scientific experiments with chaos, solitons, and fractals on the GPU; an accompanying paper is listed on the papers page.',
                ru: 'Научные опыты с хаосом, солитонами и фракталами на видеокарте; к ним есть статья на странице научных работ.',
            }, 'notStated', 'WebGL 2.0'),
            application('StrangeAttractors, TeddyHuang-00', 'teddy', 'teddyCode', {
                en: 'Browser viewer implemented with Vue, three.js through TresJS, and WebAssembly.',
                ru: 'Браузерный просмотрщик на Vue, three.js через TresJS и WebAssembly.',
            }, 'notStated', 'Vue, three.js (TresJS), WebAssembly'),
        ],
    },
    {
        id: 'desktop',
        title: {
            en: 'Desktop programs and libraries',
            ru: 'Программы для компьютера и библиотеки',
        },
        entries: [
            application('glChAoS.P', 'glchaos', null, {
                en: 'Runs up to 256 million particles in real time, shows fractals, and supports flying inside an attractor.',
                ru: 'До 256 млн частиц в реальном времени, фракталы и полёт внутри аттрактора.',
            }, 'notStated', 'C++, OpenGL'),
            application('Attractors', 'microsoft', null, {
                en: 'Windows program for a general cubic polynomial controlled with 60 sliders, with Lyapunov exponents through Matlab.',
                ru: 'Программа для Windows с общим многочленом третьей степени и 60 ползунками; показатели Ляпунова через Matlab.',
            }, 'yes', 'Windows, Matlab integration'),
            application('dynsys', 'dynsys', null, {
                en: 'Includes 35 systems, accepts custom text equations with sin, cos, exp, and log, and records AVI video.',
                ru: '35 систем, своё уравнение текстом с sin, cos, exp и log, запись видео AVI.',
            }, 'yes', 'C++'),
            application('strange-attractor-renderer', 'renderer', null, {
                en: 'Renders polynomial attractors to images.',
                ru: 'Рендер полиномиальных аттракторов в картинку.',
            }, 'notStated', 'Rust'),
            application('dysts', 'dysts', null, {
                en: 'Python library of 222 chaotic systems with parameters and characteristics, distributed under Apache 2.0.',
                ru: 'Библиотека Python с 222 хаотическими системами, параметрами и характеристиками; лицензия Apache 2.0.',
            }, 'notStated', 'Python'),
            application('attractors, vdesmond', 'vdesmond', null, {
                en: 'Python library with more than 20 systems, support for custom systems, and visual themes.',
                ru: 'Библиотека Python с более чем 20 системами, своими системами и темами оформления.',
            }, 'yes', 'Python'),
        ],
    },
];

export const APPLICATION_INTRO = {
    en: {
        lead: 'A catalogue of related browser tools, desktop programs, and libraries. It is not a ranking and the list is not complete.',
        note: 'Features below come from the projects’ own descriptions as of December 2026; the list is not complete.',
    },
    ru: {
        lead: 'Каталог близких браузерных инструментов, настольных программ и библиотек. Это не рейтинг, список не исчерпывающий.',
        note: 'Возможности ниже взяты из собственных описаний проектов по состоянию на декабрь 2026 года; список не полный.',
    },
};
