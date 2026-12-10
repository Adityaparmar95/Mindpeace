const bank=[
{id:'py-1',topic:'python',prompt:'Which keyword defines a function in Python?',options:['func','def','function','lambda'],answer:1,explanation:'The def keyword begins a named function definition.'},
{id:'py-2',topic:'python',prompt:'What is the output of print(3 // 2)?',options:['1.5','1','2','Error'],answer:1,explanation:'// performs floor division, so 3 // 2 evaluates to 1.'},
{id:'py-3',topic:'python',prompt:'Which collection stores unique values?',options:['list','tuple','set','dict'],answer:2,explanation:'A set stores distinct hashable values and removes duplicates.'},
{id:'py-4',topic:'python',prompt:'What does len([4, 8, 9]) return?',options:['2','3','4','9'],answer:1,explanation:'The list contains three elements.'},
{id:'py-5',topic:'python',prompt:'Which statement handles an exception?',options:['catch','except','error','final'],answer:1,explanation:'Python uses try/except blocks to handle exceptions.'},
{id:'js-1',topic:'javascript',prompt:'Which declaration creates a block-scoped variable that can be reassigned?',options:['var','let','const','static'],answer:1,explanation:'let is block-scoped and allows reassignment.'},
{id:'js-2',topic:'javascript',prompt:'What does typeof [] return?',options:['array','object','list','undefined'],answer:1,explanation:'Arrays are objects in JavaScript; Array.isArray checks specifically for arrays.'},
{id:'js-3',topic:'javascript',prompt:'Which method transforms each array element?',options:['filter','map','find','reduceRight'],answer:1,explanation:'map returns a new array containing each callback result.'},
{id:'web-1',topic:'web',prompt:'Which HTML element represents the main page content?',options:['<section>','<main>','<body-text>','<content>'],answer:1,explanation:'The semantic main element identifies the dominant content of the document.'},
{id:'web-2',topic:'web',prompt:'Which CSS property controls space inside an element border?',options:['margin','padding','gap','outline'],answer:1,explanation:'Padding is the inner spacing between content and border.'},
{id:'web-3',topic:'web',prompt:'What does HTTP status 404 mean?',options:['Success','Unauthorized','Not Found','Server Error'],answer:2,explanation:'404 indicates that the requested resource could not be found.'},
{id:'cs-1',topic:'computer science',prompt:'Which data structure follows FIFO order?',options:['Stack','Queue','Tree','Heap'],answer:1,explanation:'A queue removes elements in first-in, first-out order.'},
{id:'cs-2',topic:'computer science',prompt:'What is the average lookup complexity of a hash table?',options:['O(1)','O(log n)','O(n)','O(n log n)'],answer:0,explanation:'Hash tables provide average constant-time lookup, assuming a good hash distribution.'},
{id:'cs-3',topic:'computer science',prompt:'Which number is a prime number?',options:['21','27','29','33'],answer:2,explanation:'29 has exactly two positive divisors: 1 and itself.'},
{id:'cs-4',topic:'computer science',prompt:'Which SQL clause filters grouped rows?',options:['WHERE','ORDER BY','HAVING','LIMIT'],answer:2,explanation:'HAVING filters groups after GROUP BY; WHERE filters rows before grouping.'}
];
export function getMockQuestions(topic,count){
 const key=String(topic||'').toLowerCase();
 let matches=bank.filter(q=>q.topic.split(' ').some(word=>key.includes(word)||word.includes(key))||key.includes(q.topic));
 if(matches.length<count)matches=[...matches,...bank.filter(q=>!matches.includes(q))];
 return matches.slice(0,count).map(({answer,...q})=>q);
}
export function gradeMockTest(ids,answers){
 const selected=ids.map(id=>bank.find(q=>q.id===id));
 if(!ids.length||selected.some(q=>!q))return null;
 const details=selected.map((q,i)=>({id:q.id,topic:q.topic,correct:Number(answers?.[q.id])===q.answer,correctAnswer:q.answer,explanation:q.explanation}));
 const correctCount=details.filter(x=>x.correct).length;
 return {correctCount,questionCount:details.length,accuracy:Math.round(correctCount/details.length*100),details};
}
