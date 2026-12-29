const paper = (id, authors, title, publication, link, about) => ({
    id, authors, title, publication, link, about,
});

export const PAPER_SECTIONS = [
    {
        id: 'start',
        title: { en: 'Where to start', ru: 'С чего начать' },
        intro: {
            en: 'Start with Sprott for polynomial search, Yao for the numerical step, Kaboudian, Cherry and Fenton for browser-based GPU experiments, and Rössler for hyperchaos in four dimensions.',
            ru: 'Начните со Спротта для поиска в многочленах, с Яо для численного шага, с Кабудяна, Черри и Фентона для экспериментов на видеокарте в браузере и с Рёсслера для четырёхмерного гиперхаоса.',
        },
        startLinks: ['sprott93', 'yao', 'kaboudian', 'rossler79'],
        entries: [],
    },
    {
        id: 'systems',
        title: {
            en: 'Systems in the application',
            ru: 'Системы, которые есть в приложении',
        },
        entries: [
            paper('lorenz', 'E. N. Lorenz', 'Deterministic Nonperiodic Flow.',
                'J. Atmos. Sci. 20(2), 130–141, 1963', 'lorenz', {
                    en: 'Introduces the deterministic atmospheric convection model and the nonperiodic flow now known as the Lorenz attractor.',
                    ru: 'Представлена детерминированная модель атмосферной конвекции и непериодический поток, теперь известный как аттрактор Лоренца.',
                }),
            paper('rossler76', 'O. E. Rössler', 'An equation for continuous chaos.',
                'Phys. Lett. A 57(5), 397–398, 1976', 'rossler76', {
                    en: 'Presents the compact three-variable continuous chaotic system.',
                    ru: 'Представлена компактная непрерывная хаотическая система с тремя переменными.',
                }),
            paper('thomas', 'R. Thomas',
                'Deterministic chaos seen in terms of feedback circuits: analysis, synthesis, «labyrinth chaos».',
                'Int. J. Bifurcation Chaos 9(10), 1889–1905, 1999', 'thomas', {
                    en: 'Studies deterministic chaos through feedback circuits and the Thomas system.',
                    ru: 'Изучается детерминированный хаос через схемы обратной связи и система Томаса.',
                }),
            paper('aizawa', 'W. F. Langford',
                'Numerical Studies of Torus Bifurcations.',
                '285–295, 1984', 'langford', {
                    en: 'A closely related system is commonly associated with this chapter; the original source of the Aizawa system is not established.',
                    ru: 'Близкую систему часто связывают с этой главой; первоисточник системы Айзавы не установлен.',
                }),
            paper('halvorsen', 'Original author not established',
                'Original publication not established.',
                'Source details not established', 'notEstablished', {
                    en: 'A separate original publication for the Halvorsen system was not established in the notes.',
                    ru: 'Отдельная первоисточная публикация для системы Халворсена в материалах не установлена.',
                }),
        ],
    },
    {
        id: 'polynomials',
        title: { en: 'Polynomials and search', ru: 'Многочлены и поиск аттракторов' },
        entries: [
            paper('sprott93', 'J. C. Sprott', 'Automatic generation of strange attractors.',
                'Computers & Graphics 17(3), 325–332, 1993', 'sprott93', {
                    en: 'Uses random coefficients, Lyapunov-exponent filtering, and an aesthetic criterion to find strange attractors.',
                    ru: 'Случайные коэффициенты отбираются по показателю Ляпунова и критерию визуальной привлекательности.',
                }),
            paper('sprott94', 'J. C. Sprott', 'Some simple chaotic flows.',
                'Phys. Rev. E 50(2), R647–R650, 1994', 'sprott94', {
                    en: 'Catalogues 19 simple systems with quadratic terms.',
                    ru: 'Каталог из 19 простых систем с квадратичными членами.',
                }),
            paper('sprott97', 'J. C. Sprott', 'Simplest dissipative chaotic flow.',
                'Phys. Lett. A 228(4–5), 271–274, 1997', 'sprott97', {
                    en: 'Describes a particularly simple dissipative chaotic flow.',
                    ru: 'Описан особенно простой диссипативный хаотический поток.',
                }),
            paper('sprottBook', 'J. C. Sprott',
                'Strange Attractors: Creating Patterns in Chaos.',
                'Book; PDF posted by the author', 'sprottBook', {
                    en: 'A book on constructing and studying patterns formed by chaotic systems.',
                    ru: 'Книга о построении и изучении узоров, создаваемых хаотическими системами.',
                }),
        ],
    },
    {
        id: 'dimensions',
        title: { en: 'Four dimensions and more', ru: 'Четыре измерения и больше' },
        entries: [
            paper('rossler79', 'O. E. Rössler', 'An equation for hyperchaos.',
                'Phys. Lett. A 71(2–3), 155–157, 1979', 'rossler79', {
                    en: 'Introduces a four-dimensional system with hyperchaotic behaviour.',
                    ru: 'Представлена четырёхмерная система с гиперхаотическим поведением.',
                }),
            paper('hyperjerk', 'K. E. Chlouverakis, J. C. Sprott',
                'Chaotic hyperjerk systems.',
                'Chaos, Solitons & Fractals 28(3), 739–746, 2006', 'hyperjerk', {
                    en: 'Studies chaotic systems written as high-order single-variable equations.',
                    ru: 'Исследуются хаотические системы, записанные как уравнения высокой производной одной переменной.',
                }),
            paper('basios19', 'V. Basios, C. G. Antonopoulos',
                'Hyperchaos & labyrinth chaos: Revisiting Thomas–Rössler systems.',
                'J. Theor. Biol. 460, 153–159, 2019', 'basios19', {
                    en: 'Revisits hyperchaos and labyrinth chaos in Thomas–Rössler systems.',
                    ru: 'Пересматриваются гиперхаос и лабиринтный хаос в системах Томаса–Рёсслера.',
                }),
            paper('basios20', 'V. Basios, C. G. Antonopoulos, A. Latifi',
                'Labyrinth chaos: Revisiting the elegant, chaotic, and hyperchaotic walks.',
                'Chaos 30(11), 113129, 2020', 'basios20', {
                    en: 'Examines elegant walks through chaotic and hyperchaotic behaviour.',
                    ru: 'Рассматриваются элегантные блуждания через хаотическое и гиперхаотическое поведение.',
                }),
            paper('kopp26', 'M. I. Kopp',
                'A 6D hyperchaotic system with hidden attractors derived from Sprott’s time-reversible system.',
                'Preprint, December 2026', 'kopp26', {
                    en: 'Proposes a six-dimensional hyperchaotic system with tanh, so it cannot currently be entered as a polynomial in the application.',
                    ru: 'Предложена шестимерная гиперхаотическая система с tanh, поэтому сейчас её нельзя ввести в приложении как многочлен.',
                }),
        ],
    },
    {
        id: 'visualization',
        title: { en: 'Visualization', ru: 'Визуализация' },
        entries: [
            paper('kaboudian', 'A. Kaboudian, E. M. Cherry, F. H. Fenton',
                'Large-scale interactive numerical experiments of chaos, solitons and fractals in real time via GPU in a web browser.',
                'Chaos, Solitons & Fractals 121, 6–29, 2019', 'kaboudian', {
                    en: 'Presents large-scale interactive numerical experiments performed by a GPU in a web browser.',
                    ru: 'Представлены крупномасштабные интерактивные численные эксперименты на видеокарте в браузере.',
                }),
            paper('wegenkittl', 'R. Wegenkittl, H. Löffelmann, E. Gröller',
                'Visualizing the behaviour of higher dimensional dynamical systems.',
                "IEEE Visualization '97, 119–125, 1997", 'wegenkittl', {
                    en: 'Discusses ways to display more than three coordinates of a dynamical system.',
                    ru: 'Рассмотрены способы отображения более трёх координат динамической системы.',
                }),
            paper('dellnitz', 'M. Dellnitz, A. Hohmann, O. Junge, M. Rumpf',
                'Exploring invariant sets and invariant measures.',
                'Chaos 7, 221–228, 1997', 'dellnitz', {
                    en: 'Studies invariant sets and measures, including point-density information on an attractor.',
                    ru: 'Изучаются инвариантные множества и меры, в том числе плотность точек на аттракторе.',
                }),
            paper('osinga', 'H. M. Osinga, B. Krauskopf', 'Crocheting the Lorenz Manifold.',
                'Math. Intelligencer 26(4), 25–37, 2004', 'osinga', {
                    en: 'Represents a surface associated with the Lorenz system through crochet.',
                    ru: 'Поверхность, связанная с системой Лоренца, представлена вязаным объектом.',
                }),
            paper('boeing', 'G. Boeing', 'Visual Analysis of Nonlinear Dynamical Systems.',
                '2016', 'boeing', {
                    en: 'Offers an approachable introduction with open Python code.',
                    ru: 'Дано доступное введение с открытым кодом на Python.',
                }),
            paper('olszewski', 'M. Olszewski и др.',
                'Visualizing the Template of a Chaotic Attractor.',
                '2018', 'olszewski', {
                    en: 'Explores visualization of the template of a chaotic attractor.',
                    ru: 'Исследуется визуализация шаблона хаотического аттрактора.',
                }),
        ],
    },
    {
        id: 'trust',
        title: { en: 'Can the calculation be trusted?', ru: 'Можно ли верить расчёту' },
        entries: [
            paper('yao', 'L.-S. Yao', 'Computed chaos or numerical errors.',
                'Nonlinear Analysis: Modelling and Control 15(1), 109–126, 2010', 'yao', {
                    en: 'Argues, based on its abstract, that both Lorenz trajectories and statistics depend on the integration step; the conclusion is debated and can be explored with dt.',
                    ru: 'По аннотации утверждается зависимость траекторий и статистики Лоренца от шага интегрирования; вывод спорен и его можно проверить, меняя dt.',
                }),
            paper('tucker99', 'W. Tucker', 'The Lorenz attractor exists.',
                'C. R. Acad. Sci. Paris 328(12), 1197–1202, 1999', 'tucker99', {
                    en: 'Gives a rigorous proof that the Lorenz attractor exists.',
                    ru: 'Дано строгое доказательство существования аттрактора Лоренца.',
                }),
            paper('tucker02', 'W. Tucker',
                'A Rigorous ODE Solver and Smale’s 14th Problem.',
                'Found. Comput. Math. 2(1), 53–117, 2002', 'tucker02', {
                    en: 'Provides the detailed rigorous solver work behind the result.',
                    ru: 'Подробно описан строгий решатель, лежащий в основе этого результата.',
                }),
            paper('stewart', 'I. Stewart', 'The Lorenz attractor exists.',
                'Nature 406, 948–949, 2000', 'stewart', {
                    en: 'Gives a short popular account of the proof.',
                    ru: 'Дано короткое популярное изложение доказательства.',
                }),
        ],
    },
    {
        id: 'chaos',
        title: { en: 'Measuring chaos', ru: 'Как измерить хаос' },
        entries: [
            paper('ruelle', 'D. Ruelle, F. Takens', 'On the nature of turbulence.',
                'Commun. Math. Phys. 20(3), 167–192, 1971', 'ruelle', {
                    en: 'Introduces the strange-attractor perspective in the study of turbulence.',
                    ru: 'В исследовании турбулентности введено понятие странного аттрактора.',
                }),
            paper('benettin', 'G. Benettin, L. Galgani, A. Giorgilli, J.-M. Strelcyn',
                'Lyapunov Characteristic Exponents…, Part 2: Numerical application.',
                'Meccanica 15(1), 21–30, 1980', 'benettin', {
                    en: 'Describes numerical calculation of Lyapunov exponents when the equations are known.',
                    ru: 'Описан численный расчёт показателей Ляпунова при известных уравнениях.',
                }),
            paper('wolf', 'A. Wolf и др.',
                'Determining Lyapunov exponents from a time series.',
                'Physica D 16(3), 285–317, 1985', 'wolf', {
                    en: 'Explains estimation of Lyapunov exponents from measured time-series data.',
                    ru: 'Описана оценка показателей Ляпунова по измеренным временным рядам.',
                }),
            paper('grassberger', 'P. Grassberger, I. Procaccia',
                'Measuring the strangeness of strange attractors.',
                'Physica D 9(1–2), 189–208, 1983', 'grassberger', {
                    en: 'Presents the correlation-dimension approach to measuring an attractor.',
                    ru: 'Предложен подход к измерению аттрактора через корреляционную размерность.',
                }),
            paper('hidden', 'G. A. Leonov, N. V. Kuznetsov',
                'Hidden attractors in dynamical systems.',
                'Int. J. Bifurcation Chaos 23(1), 1330002, 2013', 'hidden', {
                    en: 'Studies attractors that are not found by starting near an equilibrium point.',
                    ru: 'Исследуются аттракторы, которые не удаётся найти, стартуя рядом с положением равновесия.',
                }),
        ],
    },
    {
        id: 'machine-learning',
        title: { en: 'Recent work with machine learning', ru: 'Свежее: хаос и машинное обучение' },
        entries: [
            paper('gilpin21', 'W. Gilpin',
                'Chaos as an interpretable benchmark for forecasting and data-driven modelling.',
                '2021', 'gilpin21', {
                    en: 'Uses the dysts collection of chaotic systems as an interpretable forecasting benchmark.',
                    ru: 'Коллекция хаотических систем dysts используется как интерпретируемый эталон прогнозирования.',
                }),
            paper('panda', 'J. Lai, A. Bao, W. Gilpin',
                'Panda: A pretrained forecast model for chaotic dynamics.',
                '2025', 'panda', {
                    en: 'Describes a pretrained forecasting model trained on 20,000 systems found by automatic search.',
                    ru: 'Описана предобученная модель прогнозирования для 20 тысяч систем, найденных автоматическим перебором.',
                }),
            paper('kabayama', 'T. Kabayama, Y. Kuniyoshi, K. Aihara',
                'Designing Chaotic Attractors: A Semi-supervised Approach.',
                '2024', 'kabayama', {
                    en: 'Presents a semi-supervised method for designing an attractor from a shape example.',
                    ru: 'Представлен полуконтролируемый метод построения аттрактора заданной формы по образцу.',
                }),
        ],
    },
];

