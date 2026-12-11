// Rounded Mifflin–St Jeor coefficients, matching lib/nutrition-targets.js.
export const ACTIVITY_MULTIPLIERS = Object.freeze({sedentary:1.2,lightlyActive:1.375,moderatelyActive:1.55,veryActive:1.725,extremelyActive:1.9});
export function calculateMetabolism({age,height,weight,coefficient,activity='' }={}) {
  const numeric=v=>(typeof v==='number'||typeof v==='string')&&String(v).trim()!==''&&Number.isFinite(Number(v));
  if (![age,height,weight].every(numeric)) throw new RangeError('measurements');
  const a=Number(age),h=Number(height),w=Number(weight);
  if (!Number.isInteger(a)||a<18||a>100||h<100||h>250||w<30||w>300) throw new RangeError('measurements');
  if (!['male','female'].includes(coefficient)) throw new RangeError('coefficient');
  if (activity!==''&&!Object.hasOwn(ACTIVITY_MULTIPLIERS,activity)) throw new RangeError('activity');
  const resting=10*w+6.25*h-5*a+(coefficient==='male'?5:-161);
  if (resting<=0) throw new RangeError('measurements');
  return {bmr:Math.round(resting),tdee:activity===''?null:Math.round(resting*ACTIVITY_MULTIPLIERS[activity])};
}
