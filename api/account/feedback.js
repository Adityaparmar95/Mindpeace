import { getAccountUser, getCloudDatabase, readJson, methodNotAllowed, accountFailure } from '../../server/account-auth.js';
import { cleanInput } from '../../server/cloud-store.js';
const categories=['Bug Report','Feature Idea','AI / Code Quality','General Feedback'];
export default async function handler(req,res){
 if(req.method!=='POST')return methodNotAllowed(res,['POST']);
 try{const user=await getAccountUser(req),input=readJson(req),category=cleanInput(input.category,40),message=cleanInput(input.message,4000),rating=Math.max(1,Math.min(5,Number(input.rating)||0));if(!categories.includes(category)||message.length<8||!rating)return res.status(400).json({error:'Choose a category, a 1–5 star rating, and write at least 8 characters.'});const {data,error}=await getCloudDatabase().from('mindbridge_feedback').insert({user_id:user.id,category,rating,message}).select('id,created_at').single();if(error)throw Object.assign(new Error('Feedback could not be saved. Please retry.'),{statusCode:503});return res.status(201).json({saved:true,feedback:data});}catch(error){return accountFailure(res,error);}
}
