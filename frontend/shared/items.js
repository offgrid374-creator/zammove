/**
 * shared/items.js — the common things people move, for the booking form's item picker (customer js/42-items.js).
 * Each item: n = name, g = group, kg = rough weight of one, v = rough space of one in "medium box" units,
 * fr = handle with care (fragile or an appliance). Weights and sizes are estimates for suggesting the load size and
 * the weight; the customer can always change both. Anything not here is added as "Other".
 */
(function () {
  'use strict';
  const L = (g, list) => list.map(([n, kg, v, fr]) => ({ n, g, kg, v, ...(fr ? { fr: true } : {}) }));
  window.ZITEMS = [
    ...L('Furniture', [
      ['Sofa (3-seater)', 45, 12],
      ['Sofa (2-seater)', 35, 8],
      ['Armchair', 20, 5],
      ['Dining table', 30, 8],
      ['Coffee table', 12, 3],
      ['Side table', 6, 1.5],
      ['Folding table', 8, 2],
      ['Chair', 5, 1.5],
      ['Monobloc chair', 2, 1],
      ['Office desk', 30, 6],
      ['Office chair', 12, 3],
      ['Bed frame (single)', 25, 8],
      ['Bed frame (double or queen)', 40, 12],
      ['Bunk bed', 50, 14],
      ['Mattress (single)', 12, 6],
      ['Mattress (double or queen)', 25, 10],
      ['Crib', 15, 5],
      ['Wardrobe or cabinet', 50, 12],
      ['Dresser or chest of drawers', 35, 6],
      ['Bookshelf', 25, 6],
      ['TV stand', 20, 4],
      ['Shoe rack', 8, 2],
      ['Kitchen cabinet', 30, 6],
      ['Altar or display cabinet', 30, 6, 1],
      ['Mirror (large)', 10, 2, 1],
    ]),
    ...L('Appliances', [
      ['Refrigerator', 70, 10, 1],
      ['Refrigerator (small)', 30, 5, 1],
      ['Chest freezer', 50, 8, 1],
      ['Washing machine', 40, 6, 1],
      ['Dryer', 35, 6, 1],
      ['Aircon (window type)', 35, 3, 1],
      ['Aircon (split type)', 45, 4, 1],
      ['Stove or range', 35, 5, 1],
      ['Microwave', 12, 1, 1],
      ['Water dispenser', 15, 2, 1],
      ['Electric fan', 4, 1.5],
      ['Rice cooker', 3, 0.5],
      ['LPG tank', 15, 1],
    ]),
    ...L('Electronics', [
      ['TV (up to 43 inches)', 10, 2, 1],
      ['TV (50 inches and up)', 20, 3, 1],
      ['Desktop computer', 10, 2, 1],
      ['Computer monitor', 5, 1, 1],
      ['Printer', 8, 1, 1],
      ['Speaker or sound system', 10, 2, 1],
    ]),
    ...L('Boxes and bags', [
      ['Box (small)', 5, 0.5],
      ['Box (medium)', 10, 1],
      ['Box (large)', 15, 2],
      ['Balikbayan box', 30, 3],
      ['Bag or sack', 8, 1],
      ['Suitcase', 15, 1.5],
      ['Plastic storage bin', 8, 1.5],
    ]),
    ...L('Other things', [
      ['Bicycle', 15, 4],
      ['Piano (upright)', 200, 10, 1],
      ['Potted plant', 10, 1.5, 1],
      ['Ladder', 8, 2],
      ['Toolbox', 15, 1],
      ['Exercise equipment', 40, 5],
      ['Water container (5 gallons)', 20, 1],
    ]),
  ];
  /* quick buttons under the search box */
  window.ZITEMS_QUICK = ['Box (medium)', 'Bag or sack', 'Chair', 'Dining table', 'Sofa (3-seater)', 'Refrigerator', 'Washing machine', 'TV (up to 43 inches)', 'Bed frame (double or queen)', 'Mattress (double or queen)'];
  /* the load size from the total space (medium-box units): matches the sizes in backend constants.js SIZES */
  window.ZITEMS_SIZE = v => (v <= 12 ? 'S' : v <= 35 ? 'M' : v <= 90 ? 'L' : 'XL');
})();
