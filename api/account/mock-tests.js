import { getAccountUser, getCloudDatabase, readJson, methodNotAllowed, accountFailure } from '../../server/account-auth.js';
import { cleanInput } from '../../server/cloud-store.js';
import { gradeMockTest } from '../../server/mock-question-bank.js';
export default async function handler(req,res){
 if(!['GET','POST'].includes(req.method))return methodNotAllowed(res,['GET','POST']);
 try{
  const user=await getAccountUser(req),db=getCloudDatabase();
  if(req.method==='GET'){const {data,error}=await db.from('mindbridge_mock_tests').select('id,topic,question_count,correct_count,accuracy,answers,completed_at').eq('user_id',user.id).order('completed_at',{ascending:false}).limit(50);if(error)throw Object.assign(new Error('Could not load mock test history.'),{statusCode:503});return res.status(200).json({tests:data||[]});}
  const input=readJson(req),topic=cleanInput(input.topic,120),ids=Array.isArray(input.questionIds)?input.questionIds.slice(0,15):[],answers=input.answers&&typeof input.answers==='object'?input.answers:{};
  if(!topic||![5,10,15].includes(ids.length))return res.status(400).json({error:'Choose a topic and complete a 5, 10 or 15 question test.'});
  const grade=gradeMockTest(ids,answers);if(!grade)return res.status(400).json({error:'This test is no longer valid. Generate a fresh test.'});
  const {data,error}=await db.from('mindbridge_mock_tests').insert({user_id:user.id,topic,question_count:grade.questionCount,correct_count:grade.correctCount,accuracy:grade.accuracy,answers:grade.details}).select('id,topic,question_count,correct_count,accuracy,completed_at').single();
  if(error)throw Object.assign(new Error('Your test result could not be saved.'),{statusCode:503});
  return res.status(201).json({test:data,review:grade.details});
 }catch(error){return accountFailure(res,error);}
}
