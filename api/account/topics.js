import { getAccountUser, getCloudDatabase, readJson, methodNotAllowed, accountFailure } from '../../server/account-auth.js';
import { cleanInput } from '../../server/cloud-store.js';
export default async function handler(req,res){
 if(!['GET','POST','PATCH','DELETE'].includes(req.method))return methodNotAllowed(res,['GET','POST','PATCH','DELETE']);
 try{
  const user=await getAccountUser(req),db=getCloudDatabase();
  if(req.method==='GET'){const {data,error}=await db.from('mindbridge_topics').select('*').eq('user_id',user.id).order('created_at',{ascending:false});if(error)throw Object.assign(new Error('Could not load your topics.'),{statusCode:503});return res.status(200).json({topics:data||[]});}
  const input=readJson(req);
  if(req.method==='POST'){const name=cleanInput(input.name,100),subject=cleanInput(input.subject,80);if(!name)return res.status(400).json({error:'Enter a topic name.'});const {data,error}=await db.from('mindbridge_topics').insert({user_id:user.id,name,subject}).select('*').single();if(error)throw Object.assign(new Error('Could not create this topic.'),{statusCode:503});return res.status(201).json({topic:data});}
  const id=cleanInput(input.id,80);if(!id)return res.status(400).json({error:'A topic ID is required.'});
  if(req.method==='PATCH'){const patch={};if(input.name!==undefined)patch.name=cleanInput(input.name,100);if(input.subject!==undefined)patch.subject=cleanInput(input.subject,80);if(input.mastered!==undefined)patch.mastered=Boolean(input.mastered);const {data,error}=await db.from('mindbridge_topics').update(patch).eq('id',id).eq('user_id',user.id).select('*').maybeSingle();if(error)throw Object.assign(new Error('Could not update this topic.'),{statusCode:503});if(!data)return res.status(404).json({error:'Topic not found.'});return res.status(200).json({topic:data});}
  const {error}=await db.from('mindbridge_topics').delete().eq('id',id).eq('user_id',user.id);if(error)throw Object.assign(new Error('Could not delete this topic.'),{statusCode:503});return res.status(200).json({deleted:true});
 }catch(error){return accountFailure(res,error);}
}
