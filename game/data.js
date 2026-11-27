// Shared game content. Loaded by the server (require) and by browsers (<script src="/data.js">).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MM = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const ROUNDS = 6;

  // Phase order inside one round, with timer length in seconds.
  const PHASES = [
    { id: 'event', label: 'Event', seconds: 60 },
    { id: 'swot', label: 'SWOT check', seconds: 120 },
    { id: 'hr', label: 'HR strategy', seconds: 120 },
    { id: 'expansion', label: 'Expansion', seconds: 120 },
    { id: 'because', label: 'Because', seconds: 60 },
    { id: 'results', label: 'Results', seconds: 0 },
  ];

  const START = {
    profit: 10,
    productivity: 100,
    turnover: 15,
    absenteeism: 4,
    satisfaction: 6,
  };

  const NUMBERS = [
    { id: 'share', label: 'Market share (%)', short: 'Market share', criterion: 'competitiveness', max: 25, lowerBetter: false, dp: 1 },
    { id: 'profit', label: 'Profit ($m)', short: 'Profit', criterion: 'competitiveness', max: 25, lowerBetter: false, dp: 1 },
    { id: 'productivity', label: 'Labour productivity ($k)', short: 'Labour productivity', criterion: 'efficiency', max: 15, lowerBetter: false, dp: 0 },
    { id: 'turnover', label: 'Staff turnover (%)', short: 'Staff turnover', criterion: 'efficiency', max: 15, lowerBetter: true, dp: 0 },
    { id: 'absenteeism', label: 'Absenteeism (%)', short: 'Absenteeism', criterion: 'efficiency', max: 10, lowerBetter: true, dp: 1 },
    { id: 'satisfaction', label: 'Staff satisfaction (/10)', short: 'Staff satisfaction', criterion: 'efficiency', max: 10, lowerBetter: false, dp: 1 },
  ];

  // Industries are modelled on big brands. All figures in the game are made up.
  const INDUSTRIES = [
    { id: 'hardware', name: 'Hardware', brand: 'Bunnings', strength: 'strong team culture', weakness: 'large wage bill' },
    { id: 'fastfood', name: 'Fast food', brand: "McDonald's", strength: 'huge young workforce', weakness: 'high staff turnover' },
    { id: 'supermarket', name: 'Supermarket', brand: 'Coles', strength: 'huge workforce', weakness: 'low store satisfaction' },
    { id: 'electronics', name: 'Electronics', brand: 'JB Hi-Fi', strength: 'expert staff', weakness: 'high training costs' },
    { id: 'airline', name: 'Airline', brand: 'Qantas', strength: 'skilled crews', weakness: 'industrial disputes' },
    { id: 'coffee', name: 'Coffee', brand: 'Starbucks', strength: 'friendly baristas', weakness: 'casual staff leave fast' },
    { id: 'pizza', name: 'Pizza', brand: "Domino's", strength: 'fast delivery teams', weakness: 'late-night shifts' },
    { id: 'pharmacy', name: 'Pharmacy', brand: 'Chemist Warehouse', strength: 'qualified pharmacists', weakness: 'long opening hours' },
    { id: 'softdrinks', name: 'Soft drinks', brand: 'Coca-Cola', strength: 'loyal factory staff', weakness: 'ageing workforce' },
    { id: 'furniture', name: 'Furniture', brand: 'Harvey Norman', strength: 'skilled sales staff', weakness: 'commission pressure' },
    { id: 'department', name: 'Department store', brand: 'Myer', strength: 'experienced managers', weakness: 'low morale' },
    { id: 'sport', name: 'Sporting goods', brand: 'Rebel Sport', strength: 'passionate staff', weakness: 'seasonal rosters' },
    { id: 'gyms', name: 'Gyms', brand: 'Anytime Fitness', strength: 'motivated trainers', weakness: 'small teams spread thin' },
    { id: 'bank', name: 'Banking', brand: 'Commonwealth Bank', strength: 'strong systems', weakness: 'staff burnout' },
    { id: 'fashion', name: 'Fashion', brand: 'Cotton On', strength: 'young creative staff', weakness: 'high casual turnover' },
    { id: 'fuel', name: 'Fuel', brand: 'Ampol', strength: '24/7 network', weakness: 'night-shift absenteeism' },
    { id: 'cinema', name: 'Cinemas', brand: 'Event Cinemas', strength: 'fun workplace', weakness: 'mostly casual staff' },
    { id: 'chicken', name: 'Fried chicken', brand: 'KFC', strength: 'simple systems', weakness: 'repetitive work' },
    { id: 'themepark', name: 'Theme parks', brand: 'Dreamworld', strength: 'proud ride crews', weakness: 'safety pressure' },
    { id: 'cars', name: 'Car maker', brand: 'Toyota', strength: 'efficient processes', weakness: 'rigid rosters' },
    { id: 'sportswear', name: 'Sportswear', brand: 'Nike', strength: 'strong brand pride', weakness: 'supplier labour risks' },
    { id: 'streaming', name: 'Streaming', brand: 'Netflix', strength: 'talented tech staff', weakness: 'staff poached by rivals' },
    { id: 'toys', name: 'Toys', brand: 'LEGO', strength: 'creative designers', weakness: 'slow decision making' },
    { id: 'flatpack', name: 'Flat-pack furniture', brand: 'IKEA', strength: 'clear procedures', weakness: 'huge stores to staff' },
    { id: 'burgers', name: 'Burgers', brand: "Hungry Jack's", strength: 'loyal crew leaders', weakness: 'low pay rates' },
    { id: 'beauty', name: 'Beauty', brand: 'Mecca', strength: 'expert advisers', weakness: 'high training costs' },
    { id: 'gaming', name: 'Video games', brand: 'Nintendo', strength: 'creative culture', weakness: 'crunch-time overtime' },
    { id: 'hotels', name: 'Hotels', brand: 'Hilton', strength: 'service culture', weakness: 'shift work fatigue' },
    { id: 'post', name: 'Courier', brand: 'Australia Post', strength: 'national network', weakness: 'physical injuries' },
    { id: 'discount', name: 'Discount supermarket', brand: 'Aldi', strength: 'lean teams', weakness: 'heavy workloads' },
    { id: 'office', name: 'Office supplies', brand: 'Officeworks', strength: 'reliable staff', weakness: 'flat sales' },
    { id: 'phones', name: 'Smartphones', brand: 'Apple', strength: 'highly skilled staff', weakness: 'high wage costs' },
  ];

  const EXPANSIONS = [
    { id: 'horizontal', name: 'Horizontal growth', desc: 'More of the same: new stores or buy a rival' },
    { id: 'vertical', name: 'Vertical growth', desc: 'Take over a step of your supply chain' },
    { id: 'niche', name: 'Niche market', desc: 'Serve a small, specific group of customers' },
    { id: 'exporting', name: 'Exporting', desc: 'Sell your products overseas' },
    { id: 'innovation', name: 'Innovation', desc: 'New products, services or ways of working' },
    { id: 'rnd', name: 'Research and development', desc: 'Invest in emerging technologies' },
  ];

  // The nine leadership styles (Lesson 8.1) and their best-fit expansion strategies.
  const STYLES = [
    { id: 'authoritative', name: 'Authoritative', tagline: 'in complete control', best: ['vertical'], clash: ['innovation'], why: 'Tight control of a longer supply chain.' },
    { id: 'charismatic', name: 'Charismatic', tagline: 'inspires through personality', best: ['niche'], clash: ['vertical'], why: 'Staff sell a strong, distinct identity.' },
    { id: 'bureaucratic', name: 'Bureaucratic', tagline: 'follows every rule', best: ['vertical', 'exporting'], clash: ['innovation'], why: 'Systems and compliance across sites and borders.' },
    { id: 'authentic', name: 'Authentic', tagline: 'leads by example', best: ['horizontal'], clash: [], why: 'Trust while new teams join.' },
    { id: 'coaching', name: 'Coaching', tagline: 'individual support and feedback', best: ['rnd'], clash: [], why: 'Staff must learn new skills.' },
    { id: 'mentoring', name: 'Mentoring', tagline: 'shares knowledge and expertise', best: ['horizontal', 'exporting'], clash: [], why: 'Experienced staff pass on know-how.' },
    { id: 'transactional', name: 'Transactional', tagline: 'rewards and punishment', best: ['horizontal'], clash: ['innovation'], why: 'Clear targets for fast roll-out.' },
    { id: 'transformational', name: 'Transformational', tagline: 'shared vision', best: ['innovation', 'rnd'], clash: [], why: 'Freedom and a shared vision to try new ideas.' },
    { id: 'situational', name: 'Situational', tagline: 'adapts to the situation', best: ['*'], clash: [], why: 'Adapts to whatever the strategy needs (smaller bonus).' },
  ];

  const HR = [
    { id: 'eoc', name: 'Employer of choice', desc: 'Attractive incentives so people choose to work for you and stay.', helps: 'turnover down, market share up', costs: 'profit down $1.5m', mainly: 'competitiveness (market share) and efficiency (turnover)' },
    { id: 'wellbeing', name: 'Staff wellbeing', desc: 'Support for staff health and balance.', helps: 'absenteeism and turnover down', costs: 'profit down $1m', mainly: 'efficiency (absenteeism and turnover)' },
    { id: 'dni', name: 'Diversity and inclusion', desc: 'A workforce that reflects your customers.', helps: 'satisfaction up, market share up a little', costs: 'profit down $0.5m', mainly: 'efficiency (satisfaction), with a little competitiveness' },
    { id: 'flexible', name: 'Flexible working arrangements', desc: 'Flexible rosters and hours.', helps: 'turnover down', costs: 'productivity down a little', mainly: 'efficiency (turnover)' },
    { id: 'training', name: 'Training and development', desc: 'Build staff skills for new ways of working.', helps: 'productivity up next round', costs: 'profit down $1m now', mainly: 'efficiency (productivity), paid for with profit now' },
    { id: 'restructuring', name: 'Restructuring (redundancies)', desc: 'Fewer staff, flatter structure.', helps: 'profit and productivity up', costs: 'satisfaction down, turnover up', mainly: 'competitiveness (profit), at a cost to efficiency' },
  ];

  const EVENTS = [
    {
      id: 'minwage', title: 'Minimum wage rises', factor: 'Economic', hits: 'profit',
      story: 'The Fair Work Commission lifts the minimum wage. Every wage bill goes up from now on.',
      rule: 'Every business: profit down $0.8m for good, unless you choose training and development (staff produce more per hour, so the hit is only $0.3m).',
      softenedBy: ['training'],
      prompt: 'Ask: "Which number does this hit? Is it competitiveness or efficiency? Which HR strategy would soften it?"',
      think: 'How does a rising wage bill change the way you manage your staff?',
    },
    {
      id: 'disconnect', title: 'Right to disconnect law', factor: 'Legal', hits: 'productivity',
      story: 'A new law means staff can ignore work calls and emails after hours.',
      rule: 'Every business: labour productivity down $4k, unless you choose flexible working arrangements (only down $1k).',
      softenedBy: ['flexible'],
      prompt: 'Ask: "Which HR number does this law hit? Is a law a threat or an opportunity in your SWOT?"',
      think: 'How does a new workplace law change the way you manage your staff?',
    },
    {
      id: 'flexibility', title: 'Workers want flexibility', factor: 'Social', hits: 'turnover',
      story: "Younger workers now expect flexible rosters and hours. Businesses that don't offer them are losing staff to businesses that do.",
      rule: 'Every business: staff turnover goes up 3 points, unless you choose flexible working arrangements or staff wellbeing as your HR strategy.',
      softenedBy: ['flexible', 'wellbeing'],
      prompt: 'Ask: "Which HR number does this hit? Which HR strategy would soften it? Is this a threat or an opportunity in your SWOT?"',
      think: 'How does this macro factor change the way you manage your staff?',
    },
    {
      id: 'ai', title: 'AI and automation arrive', factor: 'Technological', hits: 'productivity',
      story: 'AI tools and automation arrive in every workplace. Staff who know how to use them get much more done.',
      rule: 'A productivity gap opens: businesses that choose training and development gain $4k productivity. Everyone else drops $3k.',
      softenedBy: ['training'],
      prompt: 'Ask: "Who wins from new technology: the business or the staff? Which HR strategy turns this threat into an opportunity?"',
      think: 'What do your staff need so new technology helps them instead of replacing them?',
    },
    {
      id: 'cyclone', title: 'Cyclone closes Queensland sites', factor: 'Environmental', hits: 'absenteeism',
      story: 'A cyclone crosses the Queensland coast. Sites close, roads flood and staff have homes to repair.',
      rule: 'Every business: absenteeism up 1.5 points, unless you choose staff wellbeing (only up 0.3).',
      softenedBy: ['wellbeing'],
      prompt: 'Ask: "Which HR number does a natural disaster hit? What does a good employer do for staff after a cyclone?"',
      think: 'How should a business support staff when a disaster hits their homes?',
    },
    {
      id: 'scandal', title: 'Wage underpayment scandal', factor: 'Ethical', hits: 'satisfaction', oneBusiness: true,
      story: 'A news story reveals one business has been underpaying its staff for years.',
      rule: 'The named business: staff satisfaction down 1.5 and it loses market share, unless it chooses employer of choice to win back trust.',
      softenedBy: ['eoc'],
      prompt: 'Ask: "Why does an ethical problem hit satisfaction AND market share? What should the named business do now?"',
      think: 'Why do customers care how a business treats its staff?',
    },
    {
      id: 'plateau', title: 'Sales plateau as the market is captured', factor: 'Maturity challenge', hits: 'share',
      story: 'Almost everyone who wants your product already buys it. The market has stopped growing.',
      rule: 'Businesses that hold lose market share this round. Any expansion strategy protects you.',
      softenedBy: ['expansion'],
      prompt: 'Ask: "Why is a sales plateau a challenge of the maturity stage? Which expansion strategy suits your leadership style?"',
      think: 'How can a mature business keep growing when the market stops growing?',
    },
    {
      id: 'rival', title: 'Increasing competition from a new rival', factor: 'Maturity challenge', hits: 'share',
      story: 'A new overseas rival opens in Australia with low prices and a big advertising budget.',
      rule: 'Market share down for everyone as the rival takes 5% of the market. Employer of choice or innovation limits your loss.',
      softenedBy: ['eoc', 'innovation'],
      prompt: 'Ask: "Why does increasing competition happen in the maturity stage? How can staff become your competitive advantage?"',
      think: 'How can your staff help you compete with a new rival?',
    },
  ];

  const QUESTIONS = [
    { verb: 'Explain', text: 'Explain two challenges of the maturity stage that your business faced in the game.', lines: 5 },
    { verb: 'Explain', text: 'Explain the relationship between your leadership style and the expansion strategy you used to be competitive.', lines: 5 },
    { verb: 'Describe', text: 'Using your data, describe the situation of your business at the end of the game.', lines: 5 },
    { verb: 'Describe', text: 'Describe one macro environmental factor from the event cards that affected your human resource practices.', lines: 5 },
    { verb: 'Analyse', text: 'Complete a SWOT using your human resources data. Identify one relationship and one trend, and what they mean for competitiveness.', lines: 5, swot: true },
    { verb: 'Evaluate', text: 'Using the business criteria of competitiveness and efficiency, evaluate ONE human resource strategy you used. Make a decision about how suitable it was and recommend what your business should do next.', lines: 9 },
  ];

  const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));

  return {
    ROUNDS, PHASES, START, NUMBERS, INDUSTRIES, EXPANSIONS, STYLES, HR, EVENTS, QUESTIONS,
    INDUSTRY: byId(INDUSTRIES), EXPANSION: byId(EXPANSIONS), STYLE: byId(STYLES), HRS: byId(HR), EVENT: byId(EVENTS), NUMBER: byId(NUMBERS),
    fitOf(styleId, expansionId) {
      if (!expansionId || expansionId === 'hold') return 'none';
      const s = byId(STYLES)[styleId];
      if (!s) return 'none';
      if (s.best.includes('*')) return 'partial';
      if (s.best.includes(expansionId)) return 'best';
      if (s.clash.includes(expansionId)) return 'clash';
      return 'none';
    },
  };
});
