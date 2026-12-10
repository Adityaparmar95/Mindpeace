import { getAccountUser, getCloudDatabase, readJson, methodNotAllowed, accountFailure } from '../../server/account-auth.js';
import { cleanInput } from '../../server/cloud-store.js';
export default async function handler(req,res){
 if(!['GET','POST'].includes(req.method))return methodNotAllowed(res,['GET','POST']);
 try{const user=await getAccountUser(req),db=getCloudDatabase();if(req.method==='GET'){const {data,error}=await db.from('mindbridge_study_logs').select('*').eq('user_id',user.id).order('studied_at',{ascending:false}).limit(100);if(error)throw Object.assign(new Error('Could not load study activity.'),{statusCode:503});return res.status(200).json({logs:data||[]});}const input=readJson(req),topic=cleanInput(input.topic,120),minutes=Math.max(1,Math.min(1440,Math.floor(Number(input.minutes)||0)));if(!topic||!minutes)return res.status(400).json({error:'Enter a topic and a study duration.'});const {data,error}=await db.from('mindbridge_study_logs').insert({user_id:user.id,topic,minutes}).select('*').single();if(error)throw Object.assign(new Error('Could not save this study session.'),{statusCode:503});
  const {data:progressRow,error:progressReadError}=await db.from('mindbridge_user_progress').select('progress').eq('user_id',user.id).maybeSingle();
  if(!progressReadError){
    const current=progressRow?.progress||{},today=new Date().toISOString().slice(0,10),yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10),last=current.lastStudyDate;
    const streak=last===today?(Number(current.streak)||0):last===yesterday?(Number(current.streak)||0)+1:1;
    const {error:progressWriteError}=await db.from('mindbridge_user_progress').upsert({user_id:user.id,progress:{...current,streak,lastStudyDate:today},updated_at:new Date().toISOString()});
    if(progressWriteError)console.error('[mindbridge-study] Could not update streak:',progressWriteError.message);
  }
  return res.status(201).json({log:data});}catch(error){return accountFailure(res,error);}
}
