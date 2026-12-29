const required = ['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','DATABASE_URL'];
let failures=0;
for (const name of required) {
 const value=process.env[name]?.trim();
 let valid=Boolean(value);
 if(valid && name!=='NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') {
  try {const url=new URL(value); valid=name==='DATABASE_URL'?['postgres:','postgresql:'].includes(url.protocol)&&Boolean(url.hostname)&&Boolean(url.username)&&Boolean(url.password):url.protocol==='https:'&&Boolean(url.hostname);}catch{valid=false;}
 }
 if(!valid)failures++;
 console.log(name+': '+(valid?'formato presente':'ausente ou formato inválido'));
}
console.log('Verificação de formato apenas: não testa conexão, migrations nem login. Valores não são exibidos.');
process.exitCode=failures?1:0;
