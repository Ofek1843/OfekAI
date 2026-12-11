import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {calculateMetabolism} from '../public/js/metabolism-domain.mjs';
const {calculateNutritionTargets}=createRequire(import.meta.url)('../lib/nutrition-targets.js');
test('BMR and optional TDEE agree with the existing nutrition calculation for both coefficients and every activity level',()=>{
 for(const gender of ['male','female'])for(const activityLevel of ['sedentary','lightlyActive','moderatelyActive','veryActive','extremelyActive']){
  const input={age:30,height:180,weight:80,gender,activityLevel,goal:'maintenance'};
  const current=calculateNutritionTargets(input),result=calculateMetabolism({...input,coefficient:gender,activity:activityLevel});
  assert.equal(result.bmr,current.bmr);assert.equal(result.tdee,current.tdee);
 }
});
test('BMR alone does not silently assume an activity level or produce an eating target',()=>{
 assert.deepEqual(calculateMetabolism({age:28,height:178,weight:76,coefficient:'male'}),{bmr:1738,tdee:null});
});
test('missing, unsupported and out-of-range inputs cannot produce an estimate',()=>{
 const valid={age:28,height:178,weight:76,coefficient:'male'};
 for(const invalid of [{age:''},{age:17},{age:28.5},{age:101},{height:Infinity},{height:99},{weight:-1},{weight:301},{coefficient:''},{coefficient:'unknown'},{activity:'unknown'}])assert.throws(()=>calculateMetabolism({...valid,...invalid}),RangeError);
});
