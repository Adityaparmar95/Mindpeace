import { getAccountUser, methodNotAllowed, accountFailure } from '../../server/account-auth.js';
import { getMockQuestions } from '../../server/mock-question-bank.js';
export default async function handler(req,res){
 if(req.method!=='GET')return methodNotAllowed(res,['GET']);
 try{await getAccountUser(req);const topic=String(req.query?.topic||'Computer Science').slice(0,80);const count=[5,10,15].includes(Number(req.query?.count))?Number(req.query.count):5;return res.status(200).json({questions:getMockQuestions(topic,count)});}catch(error){return accountFailure(res,error);}
}
