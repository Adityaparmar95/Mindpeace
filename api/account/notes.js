import { getAccountUser, getCloudDatabase, readJson, methodNotAllowed, accountFailure } from '../../server/account-auth.js';
import { cleanInput } from '../../server/cloud-store.js';
export default async function handler(req, res) {
  if (!['GET','POST','PATCH','DELETE'].includes(req.method)) return methodNotAllowed(res, ['GET','POST','PATCH','DELETE']);
  try {
    const user = await getAccountUser(req); const db = getCloudDatabase();
    if (req.method === 'GET') {
      const { data, error } = await db.from('mindbridge_notes').select('id,title,content,subject,topic_id,created_at,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(200);
      if (error) throw Object.assign(new Error('Could not load your notes.'),{statusCode:503}); return res.status(200).json({notes:data||[]});
    }
    const input=readJson(req);
    if (req.method === 'POST') {
      const title=cleanInput(input.title,120), content=cleanInput(input.content,30000), subject=cleanInput(input.subject,80);
      if(!title||!content) return res.status(400).json({error:'A title and note content are required.'});
      const {data,error}=await db.from('mindbridge_notes').insert({user_id:user.id,title,content,subject}).select('*').single();
      if(error) throw Object.assign(new Error('Could not save this note.'),{statusCode:503}); return res.status(201).json({note:data});
    }
    const id=cleanInput(input.id,80); if(!id) return res.status(400).json({error:'A note ID is required.'});
    if(req.method==='PATCH'){
      const patch={updated_at:new Date().toISOString()};
      if(input.title!==undefined) patch.title=cleanInput(input.title,120);
      if(input.content!==undefined) patch.content=cleanInput(input.content,30000);
      if(input.subject!==undefined) patch.subject=cleanInput(input.subject,80);
      const {data,error}=await db.from('mindbridge_notes').update(patch).eq('id',id).eq('user_id',user.id).select('*').maybeSingle();
      if(error) throw Object.assign(new Error('Could not update this note.'),{statusCode:503}); if(!data)return res.status(404).json({error:'Note not found.'}); return res.status(200).json({note:data});
    }
    const {error}=await db.from('mindbridge_notes').delete().eq('id',id).eq('user_id',user.id);
    if(error) throw Object.assign(new Error('Could not delete this note.'),{statusCode:503}); return res.status(200).json({deleted:true});
  } catch(error){return accountFailure(res,error);}
}
