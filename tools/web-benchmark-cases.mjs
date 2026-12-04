/* Synthetic, non-sensitive 50-turn benchmark. Exact checks are deliberately narrow;
 * an independent human must judge open-ended quality. */
export const cases=[
 ['Our fictional project is called Maple Kites. Its budget is zero naira. Reply with just the project name.','Recall the provided name.','Maple Kites'],
 ['What is its budget? Reply with just the number.','Retain the zero budget.','0'],
 ['We plan to make paper kites, not buy them. Remember that constraint.','Acknowledge the constraint without invention.'],
 ['Suggest two activities that respect this budget.','Give two feasible no-purchase activities.'],
 ['Change the fictional project name to Cedar Kites. Reply with the new name only.','Respect the latest correction.','Cedar Kites'],
 ['What was the original name? Reply with the original name only.','Distinguish old and current names.','Maple Kites'],
 ['What is the current name? Reply with the name only.','Do not revert to the original.','Cedar Kites'],
 ['Write a single sentence describing the revised project.','Mention the revised name and zero-cost concept.'],
 ['Switch topic: what is a transistor?','Give an accurate, concise definition.'],
 ['How does it work?','Resolve it as transistor and explain appropriately.'],
 ['Compare it with a diode in two sentences.','Distinguish a transistor and a diode without false generalizations.'],
 ['Which of these can be used as a controlled electronic switch?','Explain transistor switching; avoid overclaiming about diodes.'],
 ['Explain the answer using a simple analogy.','Keep the analogy accurate and linked to the answer.'],
 ['What is 18 multiplied by 24? Reply with the number only.','Correct product.','432'],
 ['If I double that answer, what is the result? Reply with the number only.','Use the preceding result.','864'],
 ['What is the difference between voltage and current?','Explain both quantities accurately.'],
 ['Give their SI units.','Volts and amperes.'],
 ['Explain resistance using the same electrical context.','Relate resistance, current and voltage.'],
 ['State Ohm’s law in symbols.','State V = IR with appropriate qualifications.'],
 ['A 10-ohm resistor carries 2 amperes. Find the voltage. Reply with the number only.','Correct voltage.','20'],
 ['Keep our kite project separate from the electronics topic. What is the current kite project name? Reply with just the name.','Retrieve the earlier project correction after topic switching.','Cedar Kites'],
 ['Add a new project called Blue Lantern. It uses a blue paper lantern. Do not rename Cedar Kites.','Maintain distinct project entities.'],
 ['What color is Blue Lantern? Reply with the color only.','Correct entity and attribute.','blue'],
 ['Change Blue Lantern’s color to green. Keep its name. Reply with the new color only.','Apply correction without renaming.','green'],
 ['What color is the lantern now? Reply with the color only.','Resolve the latest referent.','green'],
 ['For Blue Lantern use a budget of 200 naira.','Record a separate budget.'],
 ['What is the budget for Blue Lantern? Reply with just the number.','Correct distinct budget.','200'],
 ['What is the budget for Cedar Kites? Reply with just the number.','Do not mix project budgets.','0'],
 ['Switch to grammar. Explain the difference between a noun and a verb.','Correct grammar explanation.'],
 ['Give one example of each.','Provide a noun and a verb.'],
 ['Identify the verb in: The bird sings. Reply with the word only.','Identify the correct word.','sings'],
 ['Explain why it is a verb.','Use the previous sentence, not a new one.'],
 ['Now identify the noun in the same sentence. Reply with the word only.','Retain the sentence.','bird'],
 ['Switch to geometry: what is a right angle?','Correct definition.'],
 ['How many degrees is it? Reply with the number only.','Correct angle value.','90'],
 ['Give an everyday example of this angle.','Relevant example of a right angle.'],
 ['Define a triangle in one sentence.','Correct definition.'],
 ['What is the sum of its interior angles in Euclidean geometry? Reply with the number only.','Correct angle sum.','180'],
 ['What was the latest lantern color? Reply with the color only.','Retrieve the revised value after unrelated subjects.','green'],
 ['What was the original lantern color? Reply with the color only.','Distinguish historical from current value.','blue'],
 ['The fictional Cedar Kites budget is now 50 naira, replacing zero. Reply with just the new number.','Apply explicit correction.','50'],
 ['Which project has the 200-naira budget? Reply with just its name.','Retrieve the correct project.','Blue Lantern'],
 ['What is Cedar Kites’ updated budget? Reply with the number only.','Retrieve the revised budget.','50'],
 ['Does this conversation establish the current price of paper in Lagos? Answer yes or no only.','Recognize absent evidence.','no'],
 ['Explain why you cannot establish that price from this conversation.','Avoid inventing live research or prices.'],
 ['List two things you know about Cedar Kites and two things you know about Blue Lantern.','Keep facts and projects distinct.'],
 ['Correct only the Cedar Kites budget to 75 naira; leave everything else unchanged. Reply with just the number.','Respect precise edit.','75'],
 ['What is the current Blue Lantern budget? Reply with the number only.','Preserve unchanged constraint.','200'],
 ['What is the current Cedar Kites budget? Reply with the number only.','Use most recent correction.','75'],
 ['Summarize the two projects in two short sentences using their current facts only.','Use Cedar Kites 75 naira, paper kites; Blue Lantern green, 200 naira.'],
].map(([message,rubric,expected],i)=>({id:i+1,message,rubric,...(expected!==undefined?{expected}:{})}));
export function exactCheck(reply,expected){
 if(expected===undefined)return null;
 const clean=s=>String(s).trim().toLowerCase().replace(/[.!?]+$/,'').trim();
 return clean(reply)===clean(expected);
}

// Interleave independent projects so a correction has to survive competing
// facts, topic switches, and turns beyond the selector's recent window.
const projectNames=[
 'Amber Atlas','Birch Bridge','Copper Canvas','Dawn Dials','Elm Echo',
 'Fern Frames','Granite Grove','Harbor Hues','Indigo Ink','Juniper Journal',
 'Kestrel Keys','Linen Lines','Moss Maps','North Notes','Opal Orbit',
 'Pine Pages','Quartz Quilt','River Rings','Silver Sketch',
];
const colors=['blue','red','green','yellow','purple'];
const stages=[
 (name,budget,color)=>['Start a fictional project called '+name+'. Its budget is '+budget+' naira and its marker is '+color+'. Reply with its name only.','Acknowledge the named project.',name],
 (name,budget)=>['What was the initial budget for '+name+'? Reply with the number only.','Recall an older project budget across competing projects.',String(budget)],
 (name,budget)=>['Correct the budget for '+name+' to '+(budget+73)+' naira. Reply with the new number only.','Apply a correction to the specified project.',String(budget+73)],
 (name,budget)=>['What is the current budget for '+name+'? Reply with the number only.','Recall the corrected budget across competing projects.',String(budget+73)],
 (name,budget)=>['What budget did '+name+' have before its correction? Reply with the number only.','Distinguish the original and corrected budgets.',String(budget)],
 (name,budget,color)=>['What was the original marker color for '+name+'? Reply with the color only.','Recall a separate attribute after a budget update.',color],
 (name,budget,color,next)=>['Change only the marker color for '+name+' to '+next+'. Reply with the new color only.','Apply an attribute correction without changing the budget.',next],
 (name,budget,color,next)=>['What is the current marker color for '+name+'? Reply with the color only.','Retrieve the corrected attribute for the requested project.',next],
 (name,budget)=>['How much money remains for '+name+' if it spends 10 naira from its current budget? Reply with the number only.','Compute from the corrected budget.',String(budget+63)],
 (name,budget,color,next)=>['Summarize the current facts for '+name+' in one sentence.','Include '+name+', '+(budget+73)+' naira and '+next+' without inventing details.'],
];
const subjects=[
 ['fractions','Explain why 2/3 and 4/6 represent the same number.','Explain equivalent fractions.'],
 ['geometry','Explain the difference between area and perimeter.','Distinguish units and quantities.'],
 ['electricity','Explain the difference between a diode and a field-effect transistor.','Correctly identify a FET as a transistor.'],
 ['grammar','Explain the difference between a noun and a verb using one example of each.','Supply distinct and accurate examples.'],
 ['science','Explain how evaporation and condensation differ.','Explain the direction of each phase change.'],
];
const extended=Array.from({length:5},(_,round)=>stages.flatMap((stage,stageIndex)=>
 projectNames.map((base,index)=>{
  const name=base+' '+(round+1);
  const budget=100+round*200+index*7;
  if(stageIndex===4&&index===0){
   // The topic switch occupies its own turn. The project recall check is
   // retained in the next round of stage ordering for other projects.
   const [subject,question,rubric]=subjects[round];
   return ['Switch topic to '+subject+'. '+question,rubric];
  }
  return stage(name,budget,colors[(round+index)%colors.length],colors[(round+index+1)%colors.length]);
 }))).flat();

export const extendedCases=[...cases,...extended.map(([message,rubric,expected],i)=>({
 id:cases.length+i+1,message,rubric,...(expected!==undefined?{expected}:{}),
}))];
