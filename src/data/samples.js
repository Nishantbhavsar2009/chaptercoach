// Original explanatory passages written for this project (not copied from any textbook).
// Licence: CC0 / public domain dedication by the project authors. Topics follow standard school science syllabi.

export const SAMPLES = [
  {
    id: 'photosynthesis',
    tryAnswers: [
      { match: 'Carbon dioxide enters the leaf through tiny pores called stomata', answers: [
        ['Subtly wrong: oxygen instead of carbon dioxide', 'Oxygen enters the leaf through tiny pores called stomata.'],
        ['Correct, in my own words', 'Carbon dioxide gets into the leaf through small pores known as stomata.'],
      ] },
    ],
    title: 'Photosynthesis (Biology, Class 9-10 level)',
    text: `Photosynthesis in green plants

Photosynthesis is the process by which green plants make their own food using light energy. The process takes place mainly in the leaves, inside tiny structures called chloroplasts. Chloroplasts contain a green pigment called chlorophyll, which absorbs light energy from the Sun. Without chlorophyll, a plant cannot capture the light energy it needs.

A plant needs three raw materials for photosynthesis: carbon dioxide, water and sunlight. Carbon dioxide enters the leaf through tiny pores called stomata. Water is absorbed from the soil by the roots and carried to the leaves through a tissue called xylem. Each stoma is surrounded by two guard cells that open and close the pore.

During photosynthesis, light energy is converted into chemical energy. The chemical energy is stored in glucose, a simple sugar. Oxygen is released as a by-product and leaves the plant through the stomata. The overall reaction can be written as six molecules of carbon dioxide plus six molecules of water producing one molecule of glucose and six molecules of oxygen.

The glucose made in the leaves is used in two ways. Some of it is used immediately for respiration to release energy for the plant. The rest is converted into starch, which is stored in the leaves, roots and seeds. A simple test for photosynthesis is to apply iodine solution to a leaf that has been kept in sunlight: starch turns iodine solution blue-black.

The rate of photosynthesis depends on several factors. A higher light intensity increases the rate until a maximum is reached. A very low temperature slows the process because the enzymes work slowly. A shortage of carbon dioxide also limits the rate. Because photosynthesis removes carbon dioxide from the air and adds oxygen, it is essential for maintaining the balance of gases in the atmosphere.`,
  },
  {
    id: 'motion',
    title: "Force and Newton's laws (Physics, Class 9 level)",
    // Developer-written example answers for the one-tap demo (not student data). Each is matched to a generated
    // explanation card by a phrase from its source answer.
    tryAnswers: [
      { match: 'depends on the net force acting on it and on its mass', answers: [
        ['Subtly wrong: torque instead of force', 'The acceleration of an object depends on the net torque acting on it and on its mass.'],
        ['Wrong: says mass does not matter', 'The acceleration of an object depends only on the net force acting on it, not on its mass.'],
        ['Correct, in my own words', 'An object’s acceleration depends on its mass and on the net force acting on it.'],
      ] },
      { match: 'a gun recoils when a bullet is fired', answers: [
        ['Subtly wrong: gun and bullet swapped', 'This idea is called the conservation of momentum, and it explains why a bullet recoils when a gun is fired.'],
        ['Correct, in my own words', 'Conservation of momentum explains why a gun recoils when a bullet is fired.'],
      ] },
    ],
    text: `Force and the laws of motion

A force is a push or a pull that can change the state of rest or motion of an object. Force is measured in newtons, and one newton is the force needed to give a mass of one kilogram an acceleration of one metre per second squared. A force can change the speed of an object, change its direction or change its shape.

The first law of motion states that an object stays at rest or keeps moving in a straight line at constant speed unless an unbalanced force acts on it. This tendency of an object to resist any change in its state of motion is called inertia. The greater the mass of an object, the greater its inertia. This is why a passenger in a bus lurches forward when the driver brakes suddenly.

The second law of motion says that the acceleration of an object depends on the net force acting on it and on its mass. The acceleration is directly proportional to the net force and inversely proportional to the mass. This relationship is written as F = ma, where F is the net force, m is the mass and a is the acceleration. A heavier cart therefore needs a larger force to reach the same acceleration as a lighter cart.

The third law of motion states that for every action there is an equal and opposite reaction. The action and reaction forces act on two different objects, so they do not cancel each other. A rocket moves upward because it pushes hot gases downward, and the gases push the rocket upward with an equal force.

Momentum is the product of the mass of an object and its velocity. The momentum of a moving object is larger when either its mass or its velocity is larger. The total momentum of a system stays constant when no external force acts on it. This idea is called the conservation of momentum, and it explains why a gun recoils when a bullet is fired.`,
  },
  {
    id: 'acids',
    title: 'Acids, bases and salts (Chemistry, Class 10 level)',
    text: `Acids, bases and salts

An acid is a substance that produces hydrogen ions when it is dissolved in water. Acids taste sour and turn blue litmus paper red. Hydrochloric acid and sulphuric acid are strong acids, while acetic acid in vinegar is a weak acid. Strong acids ionise almost completely in water, whereas weak acids ionise only partially.

A base is a substance that produces hydroxide ions in water. Bases feel soapy and turn red litmus paper blue. A base that dissolves in water is called an alkali. Sodium hydroxide and potassium hydroxide are common alkalis. Both acids and bases conduct electricity in solution because they form ions.

The pH scale measures how acidic or basic a solution is. The scale runs from 0 to 14. A solution with a pH of 7 is neutral, a pH below 7 is acidic and a pH above 7 is basic. Pure water has a pH of 7. Universal indicator shows different colours at different pH values, so it is used to estimate the pH of a solution.

A neutralisation reaction takes place when an acid reacts with a base to form a salt and water. For example, hydrochloric acid reacts with sodium hydroxide to form sodium chloride and water. Sodium chloride is common salt. Neutralisation is used in daily life: an antacid tablet neutralises excess acid in the stomach, and farmers add lime to reduce the acidity of soil.

Salts are ionic compounds formed when the hydrogen of an acid is replaced by a metal. The pH of a salt solution depends on the acid and base it came from. A salt made from a strong acid and a strong base is neutral. Washing soda and baking soda are salts of sodium that are useful in the home and in industry.`,
  },
];
