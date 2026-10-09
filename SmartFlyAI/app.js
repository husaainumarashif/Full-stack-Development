/* Live provider requests are sent through server.js; credentials stay server-side. */
let tripType='round';
let matchPriority='price';
let currentOffers=[];
let currentPriceInsight=null;
let currentPriceInsightMessage='';
let flightSearchState='idle',flightSearchError='';
let selectedDemoBooking=null;
let selectedBookingMode='flight';
let selectedBookingItem=null;
let selectedPaymentMethod='gpay';
const WELCOME_OFFER_KEY='smartfly_first_time_offer_used';
const $=id=>document.getElementById(id);
const USER_STORAGE_KEY='smartfly_user';

function getStoredUser(){
  try{
    const stored=localStorage.getItem(USER_STORAGE_KEY);
    return stored?JSON.parse(stored):null;
  }catch(error){
    return null;
  }
}

function showToast(message,type='info'){
  const toast=$('toast-notice') || document.createElement('div');
  if(!$('toast-notice')){
    toast.id='toast-notice';
    toast.className='toast-notice';
    toast.setAttribute('role','status');
    toast.setAttribute('aria-live','polite');
    document.body.appendChild(toast);
  }
  toast.textContent=message;
  toast.className=`toast-notice show ${type==='success'?'toast-success':type==='error'?'toast-error':''}`.trim();
  clearTimeout(showToast.timeoutId);
  showToast.timeoutId=setTimeout(()=>{
    toast.className='toast-notice';
  },3500);
}

function updateTopbarAuth(){
  const link=$('topbar-login-link');
  if(!link)return;
  const user=getStoredUser();
  if(!user){
    link.href='login.html';
    link.textContent='✦ Sign in';
    link.classList.remove('user-pill');
    return;
  }
  link.href='login.html';
  link.textContent=`✦ ${user.phone}`;
  link.classList.add('user-pill');
}

function requireAuth(action='continue'){
  const user=getStoredUser();
  if(user) return true;
  showToast('Please sign in before you can continue to passenger details or payment.', 'error');
  const redirect=encodeURIComponent(window.location.href);
  window.location.href=`login.html?redirect=${redirect}`;
  return false;
}
const today=new Date();
const asDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const departure=new Date(today);departure.setDate(today.getDate()+14);
const returning=new Date(departure);returning.setDate(departure.getDate()+5);
$('depart').min=asDate(today);$('depart').value=asDate(departure);$('return').min=asDate(departure);$('return').value=asDate(returning);

function cityCode(city){const known={delhi:'DEL',mumbai:'BOM',bengaluru:'BLR',bangalore:'BLR',hyderabad:'HYD',chennai:'MAA',kolkata:'CCU',pune:'PNQ',goa:'GOI',jaipur:'JAI',ahmedabad:'AMD',kochi:'COK',guwahati:'GAU',patna:'PAT',raipur:'RPR',panaji:'GOI',chandigarh:'IXC',shimla:'SLV',ranchi:'IXR',bhopal:'BHO',imphal:'IMF',shillong:'SHL',aizawl:'AJL',kohima:'DMU',bhubaneswar:'BBI',gangtok:'PYG',agartala:'IXA',lucknow:'LKO',dehradun:'DED',port:'IXZ',srinagar:'SXR',leh:'IXL',puducherry:'PNY','new delhi':'DEL',amritsar:'ATQ',agra:'AGR',prayagraj:'IXD',dimapur:'DMU',lilabari:'IXI',mopa:'GOX',dabolim:'GOI',hubballi:'HBX',varanasi:'VNS',ayodhya:'AYJ',jammu:'IXJ',bagdogra:'IXB',dibrugarh:'DIB',jorhat:'JRH',silchar:'IXS',indore:'IDR',nagpur:'NAG',aurangabad:'IXU',sambhajinagar:'IXU',nashik:'ISK',rajkot:'HSR',hubli:'HBX',belgaum:'IXG',mangalore:'IXE',mangaluru:'IXE',tiruchirappalli:'TRZ',madurai:'IXM',coimbatore:'CJB',vijayawada:'VGA',tirupati:'TIR',rajahmundry:'RJA',kadapa:'CDP',kannur:'CNN',calicut:'CCJ',kozhikode:'CCJ',bikaner:'BKB',jodhpur:'JDH',udaipur:'UDR',jaisalmer:'JSA',jabalpur:'JLR',gwalior:'GWL',surat:'STV',gaya:'GAY',darbhanga:'DBR',newark:'EWR',london:'LON',paris:'PAR',singapore:'SIN',dubai:'DXB',toronto:'YTO',sydney:'SYD',auckland:'AKL',berlin:'BER',rome:'ROM',madrid:'MAD',amsterdam:'AMS',zurich:'ZRH',tokyo:'TYO',seoul:'SEL',bangkok:'BKK',jakarta:'JKT',manila:'MNL',colombo:'CMB',kathmandu:'KTM',dhaka:'DAC',karachi:'KHI',doha:'DOH',riyadh:'RUH',istanbul:'IST',cairo:'CAI',nairobi:'NBO',johannesburg:'JNB',sao:'SAO',mexico:'MEX',buenos:'BUE'};return known[city.trim().toLowerCase()]||city.trim().slice(0,3).toUpperCase()||'---'}
function formatDate(value){if(!value)return 'Select date';return new Date(`${value}T12:00:00`).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}
function money(n){return '\u20B9'+Math.round(n).toLocaleString('en-IN')}
function search(){
  const origin=$('origin').value.trim(),destination=$('destination').value.trim();
  if(!origin||!destination)return;
  const travelers=Number($('travelers').value);
  $('origin-code').textContent=cityCode(origin);$('destination-code').textContent=cityCode(destination);
  $('results-title').textContent=`SmartFly AI flight prices from ${origin} to ${destination}`;
  $('results-subtitle').textContent=`${formatDate($('depart').value)}${tripType==='round'&&$('return').value?' – '+formatDate($('return').value):''} · ${travelers} traveler${travelers>1?'s':''} · Illustrative prices for comparison`;
  currentOffers=[];renderOffers();renderHotels();
}function updateFlightNotice(){
  const notice=$('flight-notice-copy');
  if(flightSearchState==='loading')notice.innerHTML='<b>Preparing SmartFly AI prices</b> for your route...';
  else if(flightSearchState==='preview')notice.innerHTML='<b>SmartFly AI price preview</b> — illustrative fares and schedules only. No live flight search, booking, or payment.';
  else if(flightSearchState==='stale')notice.innerHTML='<b>Search details changed</b> — search again to refresh the illustrative prices.';
  else notice.innerHTML='<b>SmartFly AI flight prices</b> — illustrative estimates for comparing airlines; not live fares or bookable flights.';
}
function invalidateFlightSearch(){
  if(flightSearchState==='preview'){flightSearchState='stale';currentOffers=[];updatePriceOutlook();renderOffers();updateFlightNotice()}
}async function searchPreviewFlights(){
  const origin=$('origin').value.trim(),destination=$('destination').value.trim(),button=$('flight-form').querySelector('button[type="submit"]');
  if(!origin||!destination)return;
  const travelers=Number($('travelers').value)||1;
  const seed=[...`${origin}|${destination}|${$('depart').value}|${$('cabin').value}`.toLowerCase()].reduce((sum,char)=>(sum*31+char.charCodeAt(0))>>>0,7);
  const airlines=[['IndiGo','6E'],['Air India','AI'],['Air India Express','IX'],['Akasa Air','QP'],['SpiceJet','SG']];
  const websites=['MakeMyTrip','Goibibo','EaseMyTrip','Yatra','Cleartrip'];
  const departureAt=new Date(`${$('depart').value}T06:30:00`),roundTrip=tripType==='round'&&Boolean($('return').value);
  flightSearchState='loading';flightSearchError='';currentOffers=[];button.disabled=true;button.textContent='Preparing...';updatePriceOutlook();
  $('flight-search-status').textContent='Preparing illustrative SmartFly AI airline prices...';
  updateFlightNotice();renderOffers();
  currentOffers=airlines.map(([name,code],index)=>{
    const outbound=new Date(departureAt.getTime()+(index*83+(seed%37))*60000),duration=95+(seed+index*41)%126,arrival=new Date(outbound.getTime()+duration*60000);
    const baseFare=Math.round((3300+(seed%1250)+index*410)*travelers*(roundTrip?1.82:1));
    const taxes=Math.round(baseFare*0.18),price=baseFare+taxes;
    let returnDepartureTime='',returnArrivalTime='';
    if(roundTrip){const returnDay=new Date(`${$('return').value}T12:00:00`);returnDay.setHours(9+index,15);returnDepartureTime=returnDay.toLocaleString('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});returnArrivalTime=new Date(returnDay.getTime()+duration*60000).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}
    const website=websites[index % websites.length];
    return {id:`preview-${seed}-${index}`,live:false,preview:true,source:'SmartFly AI preview',name,mark:code,color:'#e9f5f2',ink:'#087f78',website,websiteUrl:`https://${website.toLowerCase().replace(/\s+/g,'')}.com`,airline:{name,code,flight:'Illustrative schedule'},date:$('depart').value,departureTime:outbound.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}),arrivalTime:arrival.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}),departure:{airport:cityCode(origin)},arrival:{airport:cityCode(destination)},duration,stops:index===2||index===4?'1 stop':'Nonstop',baseFare,taxes,baggage:null,price,currency:'INR',returnDepartureTime,returnArrivalTime,validatingAirlineCodes:[code]};
  }).sort((a,b)=>a.price-b.price);
  flightSearchState='preview';
  $('flight-search-status').textContent=`${currentOffers.length} illustrative airline prices ready. Lowest example fare is shown first; these are not live offers.`;
  $('results-title').textContent=`SmartFly AI flight prices from ${origin} to ${destination}`;
  $('results-subtitle').textContent=`${formatDate($('depart').value)}${roundTrip?` – ${formatDate($('return').value)}`:''} · ${travelers} traveler${travelers===1?'':'s'} · ${$('cabin').selectedOptions[0].text} · Illustrative prices`;
  if(!liveHotelResults.length){
    const state=$('hotel-state')?.value||'Maharashtra';
    liveHotelResults=createStateDemoHotels(state,destination,stayNights(),Number($('hotel-rooms').value)||1);
    hotelSearchState='demo';
    selectedHotel=liveHotelResults[0]?.id||'';
    $('hotel-api-status').textContent=`${liveHotelResults.length} fictional SmartFly AI preview properties for ${destination}, ${state}. These are not real hotels or offers.`;
  }
  const filter=$('airline-filter'),selected=filter.value;
  filter.innerHTML='<option value="all">All airlines</option>'+[...new Set(currentOffers.map(offer=>offer.airline.name))].map(name=>`<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
  filter.value=[...filter.options].some(option=>option.value===selected)?selected:'all';
  updatePriceOutlook();button.disabled=false;button.innerHTML='<span>⌕</span> Compare prices <b>→</b>';updateFlightNotice();renderOffers();
}function renderOffers(){
  const stopsFilter=$('stops-filter').value,airlineFilter=$('airline-filter').value;
  let offers=currentOffers.filter(o=>(stopsFilter==='all'||o.stops===stopsFilter)&&(airlineFilter==='all'||o.airline.name===airlineFilter));
  $('result-count').textContent=flightSearchState==='preview'?`${offers.length} of ${currentOffers.length} SmartFly AI preview prices`:flightSearchState==='loading'?'Preparing preview prices...':`${offers.length} preview prices`;
  if(!offers.length){
    $('airline-price-comparison').hidden=true;$('airline-price-comparison').innerHTML='';
    const message=flightSearchState==='loading'?'Preparing illustrative airline prices...':flightSearchState==='stale'?'Search again to refresh the preview prices.':'Search to compare SmartFly AI illustrative airline prices.';
    $('result-list').innerHTML=`<div class="empty-results">${message}</div>`;
    $('match-summary').textContent='The lowest illustrative airline price will be highlighted after you search.';
    updateTripBudget([]);return;
  }
  if($('sort').value==='duration')offers.sort((a,b)=>a.duration-b.duration);else offers.sort((a,b)=>a.price-b.price);
  const stopCount=o=>o.stops==='Nonstop'?0:o.stops==='1 stop'?1:o.stops==='2+ stops'?2:0;
  const recommended=[...offers].sort((a,b)=>matchPriority==='time'?a.duration-b.duration:matchPriority==='stops'?(stopCount(a)-stopCount(b)||a.price-b.price):a.price-b.price)[0];
  const cheapestByWebsite=new Map();
  offers.forEach(offer=>{const prior=cheapestByWebsite.get(offer.website);if(!prior||offer.price<prior.price)cheapestByWebsite.set(offer.website,offer)});
  const websiteDeals=[...cheapestByWebsite.values()].sort((a,b)=>a.price-b.price);
  $('airline-price-comparison').hidden=websiteDeals.length<2;
  $('airline-price-comparison').innerHTML=websiteDeals.length>1?`<strong>Lowest sample price by website</strong><div>${websiteDeals.map(offer=>`<span><b>${escapeHtml(offer.website)}</b> ${money(offer.price)} · ${escapeHtml(offer.airline.name)}</span>`).join('')}</div><small>Illustrative SmartFly AI prices, not live fares.</small>`:'';
  $('match-summary').textContent=matchPriority==='price'?`SmartFly AI pick: ${recommended.website} has the cheapest illustrative fare at ${money(recommended.price)}.`:matchPriority==='time'?`SmartFly AI pick: ${recommended.website} gives the shortest illustrative schedule.`:`SmartFly AI pick: ${recommended.website} has the fewest illustrative stops.`;
  $('result-list').innerHTML=offers.map(o=>{
    const details=`<button class="book-button flight-details-button" type="button" data-flight-details="${escapeHtml(o.id)}" data-requires-auth="true">Flight fare details</button><div class="flight-offer-details" hidden>${o.returnDepartureTime?`Return schedule: ${escapeHtml(o.returnDepartureTime)} → ${escapeHtml(o.returnArrivalTime)}. `:''}Website: ${escapeHtml(o.website)} · Airline: ${escapeHtml(o.airline.name)}. Illustrative schedule and price only; not a real flight offer or booking.</div>`;
    const provider=`${o.website} · ${o.airline.name}`;
    const caption='Illustrative price preview · not live';
    const times=`<div><b>${escapeHtml(o.departureTime)}</b><small>${escapeHtml(o.departure.airport)}</small></div><div class="flight-line" aria-hidden="true"></div><div><b>${escapeHtml(o.arrivalTime)}</b><small>${escapeHtml(o.arrival.airport)}</small></div>`;
    const pricing=`<small>${$('travelers').value} traveler${$('travelers').value==='1'?'':'s'} · INR</small><small>${money(o.baseFare)} base + ${money(o.taxes)} estimated taxes · baggage not included</small>`;
    const airlineDetail=`<div class="airline-detail"><span>${escapeHtml(o.website)}</span> ${escapeHtml(o.airline.name)}</div>`;
    const isBest=o===recommended,pick=isBest?`<span class="best-tag">SMARTFLY AI PICK · ${matchPriority==='price'?'CHEAPEST SITE':matchPriority==='time'?'FASTEST SITE':'FEWEST STOPS'}</span>`:'';
    return `<article class="fare-card ${isBest?'best':''} ${o===offers[0]&&matchPriority==='price'?'lowest-fare':''}">
      <div class="provider-wrap"><div class="provider-logo" style="background:${escapeHtml(o.color)};color:${escapeHtml(o.ink)}">${escapeHtml(o.mark)}</div><div><div class="provider-name">${escapeHtml(provider)}</div><div class="provider-caption">${escapeHtml(caption)}</div>${airlineDetail}${pick}</div></div>
      <div class="flight-times">${times}</div><div class="duration">${Math.floor(o.duration/60)}h ${o.duration%60}m<small>${escapeHtml(o.stops)}</small></div><div class="fare-price">${money(o.price)}${pricing}</div>${details}
    </article>`;
  }).join('');
  $('result-list').querySelectorAll('[data-flight-details]').forEach(button=>button.addEventListener('click',()=>{
    if(!requireAuth('view flight details')) return;
    const panel=button.nextElementSibling;
    panel.hidden=!panel.hidden;
    button.textContent=panel.hidden?'Flight fare details':'Hide fare details';
  }));
  updateTripBudget(offers);
}function updateTripBudget(offers){
  const flight=flightSearchState==='preview'&&offers.length?Math.min(...offers.map(o=>o.price)):null;
  if(!liveHotelResults.length && currentOffers.length && flight!==null){
    const state=$('hotel-state')?.value||'Maharashtra';
    const destination=$('destination').value.trim()||$('hotel-destination').value.trim()||'Mumbai';
    liveHotelResults=createStateDemoHotels(state,destination,stayNights(),Number($('hotel-rooms').value)||1);
    hotelSearchState='demo';
    selectedHotel=liveHotelResults[0]?.id||'';
  }
  const stay=['live','demo'].includes(hotelSearchState)?liveHotelResults.find(item=>item.id===selectedHotel) || liveHotelResults[0]:null;
  if(flight===null||!stay){$('trip-budget-copy').textContent='Search SmartFly AI preview prices and a hotel to see an illustrative combined estimate.';$('trip-total').textContent='';return}
  const hotel=stay.totalPerRoom*stay.roomQuantity;
  const taxes=Math.round(flight*0.12 + hotel*0.08);
  const travellers=Number($('travelers').value)||1;
  const total=flight + hotel + taxes;
  const perPerson=Math.round(total / travellers);
  const savings=Math.round((flight + hotel + taxes) * 0.08);
  const savingsPct=8;
  $('trip-budget-copy').textContent='This total combines illustrative SmartFly AI flight pricing with the selected hotel price.';
  $('trip-total').innerHTML=`
    <div class="trip-estimate-wrap">
      <div class="trip-value-badge">Best value</div>
      <div class="trip-progress"><span></span></div>
    </div>
    <strong>${hotelMoney(total)}</strong>
    <small>ILLUSTRATIVE TOTAL · flight ${money(flight)} + stay ${hotelMoney(hotel,stay.currency)} + taxes ${money(taxes)}</small>
    <div class="trip-estimate-breakdown">
      <span>Per traveler: ${money(perPerson)}</span>
      <span>Estimated savings: ${money(savings)} (${savingsPct}%)</span>
    </div>
    <div class="trip-book-options">
      <button type="button" class="trip-book-button trip-book-flight" data-book-mode="flight" data-requires-auth="true">Book flight only</button>
      <button type="button" class="trip-book-button trip-book-combo" data-book-mode="combo" data-requires-auth="true">Book flight + stay</button>
    </div>
  `;
}
function updatePriceOutlook(){
  const copy=$('price-outlook-copy'),chart=$('history-chart');
  if(flightSearchState!=='preview'||!currentOffers.length){copy.textContent='Illustrative sample prices for three departure windows. These are generated examples, not live fares or a real forecast.';chart.innerHTML='';return}
  const lowest=currentOffers[0].price,seed=[...`${$('origin').value}${$('destination').value}${$('depart').value}`.toLowerCase()].reduce((sum,char)=>(sum*33+char.charCodeAt(0))>>>0,11);
  const factors=[0.94+(seed%8)/100,0.98+((seed>>>3)%8)/100,1.02+((seed>>>6)%9)/100],periods=['1–30 days','31–60 days','61–90 days'];
  const points=periods.map((period,index)=>({period,price:Math.round(lowest*factors[index]/100)*100}));
  copy.textContent='SmartFly AI illustrative fare examples for trips departing in the next three months. They are not live fares, market data, or a reliable price prediction.';
  const max=Math.max(...points.map(point=>point.price));
  chart.innerHTML=points.map(point=>{const height=Math.max(25,point.price/max*58);return `<div title="Illustrative estimate for ${point.period}: ${money(point.price)}"><i style="height:${height}px"></i><small>${point.period}</small><small>${money(point.price)}</small></div>`}).join('');
}const indiaHotelCityAliases={delhi:'Delhi',mumbai:'Mumbai',bombay:'Mumbai','navi mumbai':'Navi Mumbai',visakhapatnam:'Visakhapatnam',vizag:'Visakhapatnam',itanagar:'Itanagar',guwahati:'Guwahati',patna:'Patna',raipur:'Raipur',goa:'Goa',panaji:'Goa',ahmedabad:'Ahmedabad',chandigarh:'Chandigarh',shimla:'Shimla',ranchi:'Ranchi',bengaluru:'Bengaluru',bangalore:'Bengaluru',kochi:'Kochi',cochin:'Kochi',bhopal:'Bhopal',imphal:'Imphal',shillong:'Shillong',aizawl:'Aizawl',kohima:'Kohima',bhubaneswar:'Bhubaneswar',jaipur:'Jaipur',gangtok:'Gangtok',chennai:'Chennai',hyderabad:'Hyderabad',agartala:'Agartala',lucknow:'Lucknow',dehradun:'Dehradun',kolkata:'Kolkata','port blair':'Port Blair',daman:'Daman',srinagar:'Srinagar',leh:'Leh',kavaratti:'Kavaratti',puducherry:'Puducherry'};
let hotelPriority='value',selectedHotel='',hotelSearchState=null,liveHotelResults=[],hotelSearchError='',hotelProviderEnvironment='production';
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const hotelMoney=(amount,currency='INR')=>{try{return new Intl.NumberFormat('en-IN',{style:'currency',currency,maximumFractionDigits:0}).format(Number(amount)||0)}catch{return money(amount)}};
function buildBookingSummary(type,item){
  const flight=currentOffers[0];
  const stay=liveHotelResults.find(entry=>entry.id===selectedHotel) || liveHotelResults[0];
  if(type==='combo'){
    return `Flight: ${flight.departure.airport} to ${flight.arrival.airport} · ${flight.airline.name} · ${money(getFlightFareForPassengerCount(flight))} · Stay: ${stay.name} · ${hotelMoney(stay.totalPerRoom*stay.roomQuantity,stay.currency)} (fictional SmartFly AI preview)`;
  }
  if(type==='flight'){
    return `${item.departure.airport} to ${item.arrival.airport} · ${item.airline.name} · ${money(getFlightFareForPassengerCount(item))} (fictional SmartFly AI preview)`;
  }
  return `${item.name} · ${hotelMoney(item.totalPerRoom*item.roomQuantity,item.currency)} (fictional SmartFly AI preview)`;
}

function getPassengerCount(){
  return Math.max(1,Number($('passenger-travelers')?.value || $('travelers').value) || 1);
}

function getFlightFareForPassengerCount(item){
  const searchedTravelers=Math.max(1,Number($('travelers').value)||1);
  return Number(item?.price||0)/searchedTravelers*getPassengerCount();
}

function getBookingTotal(type,item){
  const flightFare=getFlightFareForPassengerCount(item);
  if(type==='flight') return flightFare;
  if(type==='hotel') return Number(item?.totalPerRoom * (item?.roomQuantity || 1) || 0);
  const flight=currentOffers[0];
  const stay=liveHotelResults.find(entry=>entry.id===selectedHotel) || liveHotelResults[0];
  return (getFlightFareForPassengerCount(flight) + Number((stay?.totalPerRoom || 0) * (stay?.roomQuantity || 1) || 0));
}

function hasWelcomeOfferBeenUsed(){
  try{
    return localStorage.getItem(WELCOME_OFFER_KEY)==='used';
  }catch(error){
    return false;
  }
}

function renderPassengerTotal(type,item){
  const baseTotal=getBookingTotal(type,item);
  const passengerCount=getPassengerCount();
  const offerUsed=hasWelcomeOfferBeenUsed();
  const finalTotal=offerUsed?baseTotal*0.9:baseTotal;
  $('passenger-total-box').innerHTML=`<span>Total for ${passengerCount} traveler${passengerCount===1?'':'s'}</span><strong>${money(finalTotal)}</strong>${offerUsed?'<small>Welcome offer applied · 10% off</small>':'<small>Base total before welcome offer</small>'}`;
  $('welcome-offer-box').hidden=offerUsed;
  $('welcome-offer-applied').hidden=!offerUsed;
  $('welcome-offer-message').textContent=offerUsed?`Welcome offer applied: ${money(baseTotal*0.1)} off`:'Welcome offer applied.';
}

function openPassengerDetails(type,item){
  if(!requireAuth('passenger details')) return;
  if(!item)return;
  selectedBookingMode=type;
  selectedBookingItem=item;
  const title=type==='combo'?'Passenger details for your trip':'Passenger details for your booking';
  const summary=type==='combo'
    ?`Flight: ${currentOffers[0].departure.airport} to ${currentOffers[0].arrival.airport} + stay in ${selectedHotel ? (liveHotelResults.find(entry=>entry.id===selectedHotel)?.name || 'selected stay') : 'your selected hotel'}`
    : type==='flight'
      ?`Flight: ${item.departure.airport} to ${item.arrival.airport}`
      :`Stay: ${item.name}`;
  $('passenger-form-title').textContent=title;
  $('passenger-trip-summary').textContent=summary;
  $('passenger-form').reset();
  $('passenger-travelers').value=String(Math.min(Number($('travelers').value)||1,6));
  renderTravelerFields(getPassengerCount());
  renderPassengerTotal(type,item);
  $('passenger-details-modal').showModal();
}

function openDemoBooking(type,item){
  if(!requireAuth('booking')) return;
  if(!item)return;
  selectedDemoBooking={type,item};
  const baseTotal=getBookingTotal(type,item);
  const discountedTotal=hasWelcomeOfferBeenUsed()?baseTotal*0.9:baseTotal;
  $('demo-booking-title').textContent=type==='combo'?'Review SmartFly AI trip':type==='flight'?'Review SmartFly AI flight':'Review SmartFly AI stay';
  $('demo-booking-summary').textContent=`${buildBookingSummary(type,item)} · Total: ${money(discountedTotal)}${hasWelcomeOfferBeenUsed()?' (10% welcome offer applied)':''}`;
  $('demo-book-confirm').hidden=false;
  $('demo-booking-result').textContent='No reservation or payment will be made.';
  $('demo-booking-modal').showModal();
}

function renderTravelerFields(count){
  const container=$('passenger-traveler-list');
  const previous=Array.from(container.querySelectorAll('.traveler-detail-card')).map(card=>({
    title:card.querySelector('[data-traveler-field="title"]').value,
    first:card.querySelector('[data-traveler-field="first"]').value,
    last:card.querySelector('[data-traveler-field="last"]').value
  }));
  container.innerHTML=Array.from({length:count},(_,index)=>`
    <fieldset class="traveler-detail-card">
      <legend>Traveler ${index+1}</legend>
      <div class="traveler-fields">
        <label><span>Title</span><select data-traveler-field="title"><option>Mr</option><option>Ms</option><option>Mrs</option><option>Dr</option></select></label>
        <label><span>First name</span><input data-traveler-field="first" type="text" placeholder="First name" required></label>
        <label><span>Last name</span><input data-traveler-field="last" type="text" placeholder="Last name" required></label>
      </div>
    </fieldset>
  `).join('');
  Array.from(container.querySelectorAll('.traveler-detail-card')).forEach((card,index)=>{
    const values=previous[index];
    if(!values)return;
    card.querySelector('[data-traveler-field="title"]').value=values.title;
    card.querySelector('[data-traveler-field="first"]').value=values.first;
    card.querySelector('[data-traveler-field="last"]').value=values.last;
  });
}

function getTicketPassengerName(){
  return Array.from($('passenger-traveler-list').querySelectorAll('.traveler-detail-card')).map(card=>{
    const title=card.querySelector('[data-traveler-field="title"]').value;
    const first=card.querySelector('[data-traveler-field="first"]').value.trim();
    const last=card.querySelector('[data-traveler-field="last"]').value.trim();
    return [title,first,last].filter(Boolean).join(' ');
  }).join(', ');
}

function getBookingReference(){
  return `SF-${Date.now().toString(36).toUpperCase().slice(-8)}`;
}

function getSelectedTotalForBooking(){
  if(!selectedDemoBooking) return 0;
  const baseTotal=getBookingTotal(selectedDemoBooking.type, selectedDemoBooking.item);
  return hasWelcomeOfferBeenUsed()?baseTotal*0.9:baseTotal;
}

function getTicketDetails(){
  const booking=selectedDemoBooking;
  const flight=booking?.type==='flight'?booking.item:booking?.type==='combo'?currentOffers[0]:null;
  const stay=booking?.type==='hotel'?booking.item:booking?.type==='combo'?liveHotelResults.find(item=>item.id===selectedHotel)||liveHotelResults[0]:null;
  const flightSummary=flight?`${flight.airline?.name||'Selected flight'} · ${flight.departure?.airport||''} → ${flight.arrival?.airport||''}`:'';
  const hotelSummary=stay?.name||'';
  const departureDate=$('depart').value?formatDate($('depart').value):'Not selected';
  const flightDates=tripType==='round'&&$('return').value?`${departureDate} – ${formatDate($('return').value)}`:departureDate;
  const checkinDate=$('hotel-checkin').value?formatDate($('hotel-checkin').value):'Not selected';
  const checkoutDate=$('hotel-checkout').value?formatDate($('hotel-checkout').value):'Not selected';
  const dates=booking?.type==='combo'?`Flight: ${flightDates} · Stay: ${checkinDate} – ${checkoutDate}`:booking?.type==='hotel'?`Stay: ${checkinDate} – ${checkoutDate}`:`Flight: ${flightDates}`;
  return {flight:flightSummary,hotel:hotelSummary,dates};
}

function renderPaymentForm(method){
  selectedPaymentMethod=method;
  $('payment-status').textContent='';
  $('payment-status').className='payment-status';
  document.querySelectorAll('.payment-option').forEach(button=>button.classList.toggle('selected', button.dataset.paymentMethod===method));

  if(method==='upi'){
    $('payment-method-form').innerHTML=`
      <label class="payment-field">
        <span>Select UPI ID</span>
        <select id="payment-upi-select">
          <option value="">Choose a UPI ID</option>
          <option value="smartfly@upi">smartfly@upi</option>
          <option value="booksmartfly@okaxis">booksmartfly@okaxis</option>
          <option value="smartflypay@ibl">smartflypay@ibl</option>
        </select>
      </label>
      <div id="upi-status" class="payment-hint">UPI ID validity will be checked before payment is confirmed.</div>
    `;
    const select=$('payment-upi-select');
    if(select){select.addEventListener('change',()=>{
      const value=select.value.trim();
      const valid=/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/i.test(value);
      $('upi-status').textContent=valid?`UPI ID ${value} looks valid and ready for verification.`:`Please choose a valid UPI ID.`;
      $('upi-status').classList.toggle('payment-hint-valid', valid);
      $('upi-status').classList.toggle('payment-hint-invalid', !valid);
    });}
    return;
  }

  const idMap={gpay:'Enter GPay number', phonepe:'Enter PhonePe number', paytm:'Enter Paytm number'};
  const hintMap={gpay:'Use your linked GPay UPI/mobile number', phonepe:'Use your linked PhonePe UPI/mobile number', paytm:'Use your linked Paytm UPI/mobile number'};
  $('payment-method-form').innerHTML=`
    <label class="payment-field">
      <span>${idMap[method] || 'Mobile / UPI'}</span>
      <input id="payment-mobile" type="text" value="" placeholder="e.g. 98765 43210 or name@upi" required>
    </label>
    <div class="payment-hint">${hintMap[method] || 'Use the linked number for this payment option.'}</div>
  `;

  if(method==='bank'){
    $('payment-method-form').innerHTML=`
      <div class="bank-grid">
        <label class="payment-field">
          <span>Account holder name</span>
          <input id="payment-holder-name" type="text" placeholder="Holder name" required>
        </label>
        <label class="payment-field">
          <span>Account number</span>
          <input id="payment-account-number" type="text" inputmode="numeric" placeholder="Enter account number" required>
        </label>
        <label class="payment-field">
          <span>IFSC code</span>
          <input id="payment-ifsc" type="text" placeholder="e.g. SBIN0001234" required>
        </label>
      </div>
      <div class="payment-hint">Bank transfer is verified using the holder name, account number, and IFSC code.</div>
    `;
  }
}

function validatePaymentDetails(){
  const method=selectedPaymentMethod;
  if(method==='upi'){
    const value=$('payment-upi-select')?.value?.trim() || '';
    const valid=/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/i.test(value);
    if(!valid){
      $('payment-status').textContent='Please choose a valid UPI ID before verifying.';
      $('payment-status').className='payment-status payment-error';
      return false;
    }
    $('payment-status').textContent='UPI ID verified successfully.';
    $('payment-status').className='payment-status payment-success';
    return true;
  }

  if(method==='bank'){
    const holder=($('payment-holder-name')?.value || '').trim();
    const account=($('payment-account-number')?.value || '').trim();
    const ifsc=($('payment-ifsc')?.value || '').trim();
    const valid=holder && account.length >= 8 && /^[A-Z]{4}0[A-Z0-9]{6}$/i.test(ifsc);
    if(!valid){
      $('payment-status').textContent='Please enter valid bank details including holder name, account number, and IFSC code.';
      $('payment-status').className='payment-status payment-error';
      return false;
    }
    $('payment-status').textContent='Bank details verified successfully.';
    $('payment-status').className='payment-status payment-success';
    return true;
  }

  const value=($('payment-mobile')?.value || '').trim();
  if(!value){
    $('payment-status').textContent='Please enter your linked payment details before verifying.';
    $('payment-status').className='payment-status payment-error';
    return false;
  }
  const valid=value.length>=8;
  if(!valid){
    $('payment-status').textContent='Payment details look incomplete. Please check the number or UPI ID.';
    $('payment-status').className='payment-status payment-error';
    return false;
  }
  $('payment-status').textContent='Payment details verified successfully.';
  $('payment-status').className='payment-status payment-success';
  return true;
}

function openPaymentModal(){
  renderPaymentForm(selectedPaymentMethod || 'gpay');
  $('payment-modal').showModal();
}

function openTicketModal(){
  const ref=getBookingReference();
  const passengerName=getTicketPassengerName();
  const details=getTicketDetails();
  const total=getSelectedTotalForBooking();
  $('ticket-reference').textContent=ref;
  $('ticket-passenger').textContent=passengerName || 'Passenger';
  $('ticket-flight').textContent=details.flight;
  $('ticket-flight-row').hidden=!details.flight;
  $('ticket-hotel').textContent=details.hotel;
  $('ticket-hotel-row').hidden=!details.hotel;
  $('ticket-dates').textContent=details.dates;
  $('ticket-payment').textContent=selectedPaymentMethod.toUpperCase();
  $('ticket-total').textContent=money(total);
  $('ticket-modal').showModal();
}

function downloadTicket(){
  const ref=$('ticket-reference').textContent;
  const passengerName=getTicketPassengerName();
  const details=getTicketDetails();
  const rows=[
    `<div class="row"><span>Booking reference</span><strong>${escapeHtml(ref)}</strong></div>`,
    `<div class="row"><span>Passenger</span><strong>${escapeHtml(passengerName || 'Passenger')}</strong></div>`,
    details.flight?`<div class="row"><span>Flight</span><strong>${escapeHtml(details.flight)}</strong></div>`:'',
    details.hotel?`<div class="row"><span>Hotel</span><strong>${escapeHtml(details.hotel)}</strong></div>`:'',
    `<div class="row"><span>Travel dates</span><strong>${escapeHtml(details.dates)}</strong></div>`,
    `<div class="row"><span>Payment method</span><strong>${escapeHtml(selectedPaymentMethod.toUpperCase())}</strong></div>`,
    `<div class="row total"><span>Total paid</span><strong>${escapeHtml(money(getSelectedTotalForBooking()))}</strong></div>`
  ].join('');
  const content=`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>SmartFly AI Ticket ${escapeHtml(ref)}</title>
  <style>
    *{box-sizing:border-box}body{margin:0;padding:36px 16px;background:#f4f8f5;color:#17333c;font-family:Arial,sans-serif}.ticket{max-width:620px;margin:0 auto;padding:32px;border:1px solid #dce9e3;border-radius:16px;background:#fff;box-shadow:0 20px 70px #17333c22}.brand{display:flex;justify-content:center;align-items:center;gap:10px;margin-bottom:24px}.mark{display:grid;place-items:center;width:36px;height:36px;border-radius:11px;background:linear-gradient(145deg,#11a4a0,#087078);color:#fff;font-size:22px}.brand-name{font-size:20px;font-weight:800}.brand-name span{color:#0b8883}.eyebrow{margin:0;color:#0c8981;font-size:11px;font-weight:700;letter-spacing:1px;text-align:center}.title{margin:9px 0 22px;font-size:25px;text-align:center}.details{display:grid;gap:0;padding:20px;border:1px solid #dfeae7;border-radius:12px;background:#f9fdfb}.row{display:flex;justify-content:space-between;gap:18px;padding:13px 0;border-bottom:1px dashed #dfe8e5;font-size:14px}.row:first-child{padding-top:0}.row:last-child{padding-bottom:0;border:0}.row span{color:#697d7b}.row strong{text-align:right;color:#143f3d}.row.total strong{color:#0c8981;font-size:19px}.note{margin:18px 0 0;color:#72857f;font-size:12px;text-align:center}@media print{body{padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}.ticket{max-width:none;border:0;box-shadow:none}}
  </style>
</head>
<body>
  <main class="ticket">
    <div class="brand"><span class="mark">✳</span><strong class="brand-name">SmartFly <span>AI</span></strong></div>
    <p class="eyebrow">BOOKING CONFIRMED</p>
    <h1 class="title">Your ticket has been booked</h1>
    <section class="details">${rows}</section>
    <p class="note">This is a SmartFly AI demo ticket. Not a real reservation.</p>
  </main>
</body>
</html>`;

  const blob=new Blob([content],{type:'text/html;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=`smartfly-ticket-${ref}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast('Ticket downloaded successfully.', 'success');
}

function mapLiveHotel(result,nights){
  const amount=Number(result.price?.total)||0,roomCount=Number(result.roomQuantity)||1;
  const coords=result.latitude&&result.longitude&&result.cityLatitude&&result.cityLongitude;
  let locationScore=999;
  if(coords){const rad=n=>n*Math.PI/180,dLat=rad(result.latitude-result.cityLatitude),dLon=rad(result.longitude-result.cityLongitude),a=Math.sin(dLat/2)**2+Math.cos(rad(result.cityLatitude))*Math.cos(rad(result.latitude))*Math.sin(dLon/2)**2;locationScore=6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a))}
  const address=[...(result.address?.lines||[]),result.address?.cityName,result.address?.postalCode].filter(Boolean).join(', ');
  const cancellation=result.policies?.cancellation||{},free=['FULL_REFUNDABLE','FREE_CANCELLATION'].includes(cancellation.type);
  const excludedTaxes=(result.price?.taxes||[]).filter(tax=>tax.included===false),taxNote=excludedTaxes.length?'Some taxes may be payable separately':result.price?.taxes?.length?'Tax details supplied by provider':'Tax inclusion not specified';
  return {id:`${result.hotelId}-${result.offerId}`,hotelId:result.hotelId,offerId:result.offerId,name:result.name,kind:result.category?`${result.category}-star hotel`:'Hotel',area:address||`${result.city}${result.countryCode?`, ${result.countryCode}`:''}`,rating:result.category||'',reviews:null,night:amount/Math.max(1,nights),free,breakfast:/BREAKFAST/i.test(result.boardType||'')||/BREAKFAST/i.test(result.room?.description?.text||''),locationScore,currency:result.price?.currency||'INR',live:true,demo:false,totalPerRoom:amount,roomQuantity:roomCount,roomDescription:result.room?.description?.text||result.room?.typeEstimated?.category||'Room details supplied by Amadeus',cancellationText:cancellation.description?.text||cancellation.type||'Cancellation details not supplied',taxNote,mapUrl:coords?`https://www.google.com/maps/search/?api=1&query=${result.latitude},${result.longitude}`:'',provider:'Amadeus',tag:'Current offer',thumbnail:hotelPhotoUrl(`${result.hotelId}-${result.name}`)};
}
const indiaStateCapitals={"Andhra Pradesh":"Visakhapatnam","Arunachal Pradesh":"Itanagar","Assam":"Guwahati","Bihar":"Patna","Chhattisgarh":"Raipur","Goa":"Panaji","Gujarat":"Ahmedabad","Haryana":"Gurugram","Himachal Pradesh":"Shimla","Jharkhand":"Ranchi","Karnataka":"Bengaluru","Kerala":"Kochi","Madhya Pradesh":"Bhopal","Maharashtra":"Mumbai","Manipur":"Imphal","Meghalaya":"Shillong","Mizoram":"Aizawl","Nagaland":"Kohima","Odisha":"Bhubaneswar","Punjab":"Amritsar","Rajasthan":"Jaipur","Sikkim":"Gangtok","Tamil Nadu":"Chennai","Telangana":"Hyderabad","Tripura":"Agartala","Uttar Pradesh":"Lucknow","Uttarakhand":"Dehradun","West Bengal":"Kolkata"};
const demoHotelStyles=['Cedar Court','Monsoon House','Lotus Quay','Amber Courtyard','The Fern Atrium','Riverstone Lodge','Blue Orchid Suites','Crown & Canopy','Mango Grove Retreat','The Copper Roof','Saffron Pavilion','Cloudline Residency'];
const demoHotelPhotos=['photo-1566073771259-6a8506099945','photo-1564501049412-61c2a3083791','photo-1571896349842-33c89424de2d','photo-1582719508461-905c673771fd','photo-1542314831-068cd1dbfeeb','photo-1568084680786-a84f91d1153c','photo-1578683010236-d716f9a3f461','photo-1590490360182-c33d57733427','photo-1611892440504-42a792e24d32','photo-1566665797739-1674de7a421a','photo-1596436889106-be35e843f974','photo-1571003123894-1f0594d2b5d9'];
function hotelPhotoUrl(key){const hash=[...String(key)].reduce((sum,char)=>(sum*31+char.charCodeAt(0))>>>0,7),index=hash%demoHotelPhotos.length;return `https://images.unsplash.com/${demoHotelPhotos[index]}?auto=format&fit=crop&w=480&q=75`}
function createStateDemoHotels(state,destination,nights,rooms){
  const city=destination||indiaStateCapitals[state],seed=[...`${state}${city}`.toLowerCase()].reduce((n,c)=>n+c.charCodeAt(0),0);
  // A step of five cycles through all 12 images once per state, while the state/city seed changes which image each hotel receives.
  return demoHotelStyles.map((style,i)=>{const night=3300+(seed%1700)+i*475,free=i%3!==2,breakfast=i%2===1,photoIndex=(seed+i*5)%demoHotelPhotos.length;return {id:`demo-hotel-${state.toLowerCase().replace(/\s/g,'-')}-${i}`,name:`${style} ${city} ${state}`,kind:`${3+i%3}-star SmartFly AI hotel preview`,area:`${['Old Town','Riverside','Garden Quarter','Central District'][i%4]}, ${city}`,night,rating:String(3+i%3),free,breakfast,locationScore:i+1,tag:i===0?'Best value':i===1?'Comfort pick':'SmartFly AI preview',roomDescription:`${['Classic double','Garden view','Deluxe king','City view'][i%4]} room`,cancellationText:free?'Free cancellation for this SmartFly AI listing':'Illustrative non-refundable rate',taxNote:'Illustrative SmartFly AI total; not a quote',provider:'SmartFly AI preview listings',totalPerRoom:night*nights,roomQuantity:rooms,currency:'INR',live:false,demo:true,mapUrl:'',thumbnail:`https://images.unsplash.com/${demoHotelPhotos[photoIndex]}?auto=format&fit=crop&w=480&q=75`}});
}
async function requestLiveHotelOffers(){
  const button=$("hotel-search-form").querySelector("button[type=\"submit\"]");
  button.disabled=true;$('hotel-demo-preview').disabled=true;button.textContent="Searching...";hotelSearchState="loading";hotelSearchError="";
  $("hotel-api-status").textContent="Searching Amadeus hotel inventory and current offers...";liveHotelResults=[];renderHotels();updateTripBudget(currentOffers);
  try{
    const response=await fetch('/api/hotels/search',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({destination:$('hotel-destination').value.trim(),countryCode:'IN',checkInDate:$('hotel-checkin').value,checkOutDate:$('hotel-checkout').value,adults:Number($('hotel-adults').value),rooms:Number($('hotel-rooms').value)}),signal:AbortSignal.timeout(45000)});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(payload.error||`Hotel search failed (HTTP ${response.status}).`);
    hotelProviderEnvironment=payload.environment||'production';
    liveHotelResults=(payload.results||[]).map(item=>mapLiveHotel(item,stayNights()));
    hotelSearchState='live';selectedHotel=liveHotelResults[0]?.id||'';
    $('hotel-api-status').textContent=liveHotelResults.length?`${liveHotelResults.length} Amadeus offers for ${payload.city||$('hotel-destination').value} · ${stayNights()} nights · ${hotelProviderEnvironment==='test'?'TEST DATA - not live availability':'live provider results'}.`:`Amadeus returned no available hotel offers for these dates. Try another destination or dates.`;
  }catch(error){hotelSearchState='error';hotelSearchError=error.name==='TimeoutError'?'The hotel provider took too long to respond. Please try again.':error.message;$('hotel-api-status').textContent=`Hotel search unavailable: ${hotelSearchError}`}
  finally{button.disabled=false;$('hotel-demo-preview').disabled=false;button.textContent='Search Amadeus offers';renderHotels();updateTripBudget(currentOffers)}
}
const stayNights=()=>{const a=new Date(`${$('hotel-checkin').value}T12:00:00`),b=new Date(`${$('hotel-checkout').value}T12:00:00`);return Math.max(1,Math.round((b-a)/86400000))};
function syncHotelSearch(){
  $('hotel-checkin').value=$('depart').value;
  $('hotel-checkout').value=tripType==='round'&&$('return').value?$('return').value:$('depart').value;
  if($('hotel-checkout').value<=$('hotel-checkin').value){const next=new Date(`${$('hotel-checkin').value}T12:00:00`);next.setDate(next.getDate()+1);$('hotel-checkout').value=asDate(next)}
  $('hotel-adults').value=String(Math.min(6,Number($('travelers').value)||1));
}
function renderHotels(){
  const nights=stayNights(),rooms=Number($('hotel-rooms').value)||1,inputCity=$('hotel-destination').value.trim(),city=indiaHotelCityAliases[inputCity.toLowerCase()]||inputCity,filter=$('hotel-filter').value,budget=$('hotel-budget-filter').value;
  document.querySelector('.hotel-heading p').textContent=`${city||inputCity||'Choose a destination'} - ${nights} night${nights===1?'':'s'} - ${$('hotel-adults').value} adult${$('hotel-adults').value==='1'?'':'s'} - ${rooms} room${rooms===1?'':'s'}.`;
  const liveMode=hotelSearchState==='live',demoMode=hotelSearchState==='demo';
  document.querySelector('.hotel-map').hidden=true;
  document.querySelector('[data-hotel-priority="review"]').textContent=liveMode?'Hotel category':'Top rated';
  document.querySelector('[data-hotel-priority="location"]').textContent=liveMode?'Nearest city centre':'Best location';
  document.querySelector('.hotel-provider-label').innerHTML=liveMode?`<i></i> ${hotelProviderEnvironment==='test'?'Amadeus test data - not live':'Live Amadeus offers'}`:demoMode?'<i></i> Fictional SmartFly AI hotels':'<i></i> Search live offers or show SmartFly AI hotels';
  let stays=(liveMode||demoMode?liveHotelResults:[]).filter(s=>(filter==='all'||filter==='free'&&s.free||filter==='breakfast'&&s.breakfast)&&(budget==='all'||s.totalPerRoom*s.roomQuantity<=Number(budget)));
  stays.sort((a,b)=>hotelPriority==='review'?Number(b.rating||0)-Number(a.rating||0):hotelPriority==='location'?a.locationScore-b.locationScore:a.night-b.night);
  if(stays.length&&!stays.some(s=>s.id===selectedHotel))selectedHotel=stays[0].id;
  $('hotel-list').innerHTML=stays.length?stays.map((s,i)=>{const total=s.totalPerRoom*s.roomQuantity,price=hotelMoney(total,s.currency||'INR'),nightPrice=hotelMoney(s.night,s.currency||'INR'),place=`<p class="hotel-area">${escapeHtml(s.area)}</p>${s.mapUrl?`<a class="hotel-location-link" href="${escapeHtml(s.mapUrl)}" target="_blank" rel="noopener noreferrer">View on map</a>`:''}`,rating=s.rating?`<b>${escapeHtml(s.rating)}-star category</b><span>Guest score not supplied</span>`:'<b>Guest rating unavailable</b><span>Not supplied by Amadeus</span>',terms=`<span>${s.free?'Free cancellation':'Check cancellation policy'}</span><span>${s.breakfast?'Breakfast included':'Meal plan not specified'}</span>`,reason=`Room: ${escapeHtml(s.roomDescription)}`,more=`${s.demo?'SmartFly AI hotel details':'Amadeus offer ID: '+escapeHtml(s.offerId)}. Cancellation: ${escapeHtml(s.cancellationText)}. ${escapeHtml(s.taxNote)}.`;return `<article class="hotel-card ${s.id===selectedHotel?'selected':''}" data-hotel-card="${escapeHtml(s.id)}" tabindex="0" aria-label="${escapeHtml(s.name)}, total ${price}"><div class="hotel-photo"><img class="hotel-thumbnail" src="${escapeHtml(s.thumbnail)}" alt="Illustrative hotel photo" loading="lazy" onerror="this.hidden=true"><span>${escapeHtml(s.name.split(' ').map(w=>w[0]).join(''))}</span></div><div class="hotel-info"><div class="hotel-card-top"><span class="hotel-kind">${escapeHtml(s.kind)}</span><span class="hotel-tag ${i===0?'primary':''}">${i===0?(hotelPriority==='review'?'Highest category':hotelPriority==='location'?'Closest':'Best value'):escapeHtml(s.tag)}</span></div><h4>${escapeHtml(s.name)}</h4><div class="hotel-rating">${rating}</div>${place}<div class="hotel-terms">${terms}</div><p class="hotel-reason">${reason}</p></div><div class="hotel-price"><small>${nights} nights - ${rooms} room${rooms===1?'':'s'} - ${nightPrice}/night</small><b>${price}</b><span>${s.demo?'Illustrative total':'Provider total'}</span><small class="hotel-provider">${escapeHtml(s.provider)}</small><small class="hotel-tax-note">${escapeHtml(s.taxNote)}</small><button type="button" class="hotel-details" data-live="${!s.demo}" data-hotel-details="${escapeHtml(s.id)}">${s.demo?'SmartFly AI stay details':'Offer details'}</button>${s.demo?`<button type="button" class="book-button demo-book-action" data-demo-book-hotel="${escapeHtml(s.id)}">Try SmartFly AI booking</button>`:''}<div class="hotel-expanded" hidden>${more}</div></div></article>`}).join(''):hotelSearchState==='loading'?'<div class="empty-results">Searching Amadeus hotel availability and prices...</div>':hotelSearchState==='error'?`<div class="empty-results">${escapeHtml(hotelSearchError||'Could not load Amadeus offers. Please try again.')}</div>`:liveMode?'<div class="empty-results">Amadeus returned no available hotels for these dates. Try other dates or destination.</div>':demoMode?'<div class="empty-results">No SmartFly AI properties match the selected filters.</div>':'<div class="empty-results">Search Amadeus for current offers, or use “Show SmartFly AI hotels” to preview SmartFly AI properties.</div>';
}
document.querySelectorAll('[data-hotel-priority]').forEach(b=>b.addEventListener('click',()=>{hotelPriority=b.dataset.hotelPriority;selectedHotel='';document.querySelectorAll('[data-hotel-priority]').forEach(x=>x.classList.toggle('active',x===b));renderHotels()}));
$('hotel-filter').addEventListener('change',()=>{selectedHotel='';renderHotels()});$('hotel-budget-filter').addEventListener('change',()=>{selectedHotel='';renderHotels()});
  $('hotel-list').addEventListener('click',e=>{const book=e.target.closest('[data-demo-book-hotel]');if(book){openDemoBooking('hotel',liveHotelResults.find(s=>s.id===book.dataset.demoBookHotel));return}const details=e.target.closest('[data-hotel-details]');if(details){const panel=details.parentElement.querySelector('.hotel-expanded');panel.hidden=!panel.hidden;details.textContent=panel.hidden?(details.dataset.live==='true'?'Offer details':'SmartFly AI stay details'):'Hide details';return}const card=e.target.closest('[data-hotel-card]');if(card){selectedHotel=card.dataset.hotelCard;updateTripBudget(currentOffers);document.querySelectorAll('[data-hotel-card]').forEach(c=>c.classList.toggle('selected',c===card));renderHotels()}});
$('hotel-list').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-hotel-card]')){e.preventDefault();e.target.click()}});
syncHotelSearch();
$('hotel-state').addEventListener('change',()=>{$('hotel-destination').value=indiaStateCapitals[$('hotel-state').value];hotelSearchState=null;liveHotelResults=[];$('hotel-api-status').textContent='Search to create fictional SmartFly AI preview stays.';renderHotels()});
$('hotel-demo-preview').addEventListener('click',()=>{const state=$('hotel-state').value,destination=$('hotel-destination').value.trim()||indiaStateCapitals[state];liveHotelResults=createStateDemoHotels(state,destination,stayNights(),Number($('hotel-rooms').value)||1);hotelSearchState='demo';selectedHotel=liveHotelResults[0].id;$('hotel-api-status').textContent=`${liveHotelResults.length} fictional SmartFly AI preview properties for ${destination}, ${state}. These are not real hotels or offers.`;renderHotels();updateTripBudget(currentOffers)});
const syncStayDates=()=>{$('hotel-destination').value=$('destination').value;const match=Object.entries(indiaStateCapitals).find(([,city])=>city.toLowerCase()===$('destination').value.trim().toLowerCase());if(match)$('hotel-state').value=match[0];syncHotelSearch();hotelSearchState=null;liveHotelResults=[];$('hotel-api-status').textContent='Search to create fictional SmartFly AI preview stays.';renderHotels();updateTripBudget(currentOffers)};
$('hotel-search-form').addEventListener('submit',e=>{e.preventDefault();if($('hotel-checkout').value<=$('hotel-checkin').value){$('hotel-checkout').setCustomValidity('Check-out must be after check-in.');$('hotel-checkout').reportValidity();return}$('hotel-checkout').setCustomValidity('');requestLiveHotelOffers()});
['hotel-destination','hotel-checkin','hotel-checkout','hotel-adults','hotel-rooms','hotel-state'].forEach(id=>$(id).addEventListener('change',()=>{$('hotel-checkout').setCustomValidity('');hotelSearchState=null;liveHotelResults=[];$('hotel-api-status').textContent='Search to create fictional SmartFly AI preview stays.';renderHotels();updateTripBudget(currentOffers)}));
renderHotels();
const pageNames=['flights','stays','how-it-works'];
function showPage(page,writeHistory=true){
  if(!pageNames.includes(page))page='flights';
  document.body.dataset.page=page;
  $('search').hidden=page!=='flights';
  $('results').hidden=page==='how-it-works';
  $('how-it-works').hidden=page!=='how-it-works';
  document.querySelector('.hotel-discovery').hidden=page!=='stays';
  ['.results-heading','.notice','.filter-bar','.match-panel','.result-list','.results-foot','.trip-budget','.price-history'].forEach(selector=>{
    const element=document.querySelector(selector);
    if(element)element.hidden=page!=='flights';
  });
  document.querySelectorAll('[data-page-link]').forEach(link=>{
    const active=link.dataset.pageLink===page;
    if(link.matches('nav a')){
      link.classList.toggle('nav-active',active);
      if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
    }
  });
  if(writeHistory&&location.hash!==`#${page}`)history.pushState(null,'',`#${page}`);
  document.title=`SmartFly AI â€” ${page==='how-it-works'?'How it works':page==='stays'?'Find stays':'Find flights'}`;
  window.scrollTo({top:0,behavior:'smooth'});
}
document.querySelectorAll('[data-page-link]').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();showPage(link.dataset.pageLink)}));
window.addEventListener('hashchange',()=>showPage(location.hash.slice(1),false));
window.addEventListener('popstate',()=>showPage(location.hash.slice(1),false));
$('flight-form').addEventListener('submit',e=>{e.preventDefault();$('flight-search-status').textContent='Preparing illustrative flight prices...';$('results').scrollIntoView({behavior:'smooth',block:'start'});syncStayDates();searchPreviewFlights()});
$('sort').addEventListener('change',renderOffers);
$('cabin').addEventListener('change',invalidateFlightSearch);
$('stops-filter').addEventListener('change',renderOffers);
$('airline-filter').addEventListener('change',renderOffers);
$('clear-filters').addEventListener('click',()=>{$('stops-filter').value='all';$('airline-filter').value='all';renderOffers()});
document.querySelectorAll('.match-option').forEach(button=>button.addEventListener('click',()=>{matchPriority=button.dataset.priority;document.querySelectorAll('.match-option').forEach(option=>option.classList.toggle('active',option===button));renderOffers()}));
document.querySelectorAll('.trip-tab').forEach(button=>button.addEventListener('click',()=>{tripType=button.dataset.trip;document.querySelectorAll('.trip-tab').forEach(b=>b.classList.toggle('selected',b===button));$('return-field').hidden=tripType==='oneway';$('return').required=tripType==='round';syncStayDates();invalidateFlightSearch()}));
$('swap').addEventListener('click',()=>{const a=$('origin').value;$('origin').value=$('destination').value;$('destination').value=a;$('origin-code').textContent=cityCode($('origin').value);$('destination-code').textContent=cityCode($('destination').value);invalidateFlightSearch()});
$('depart').addEventListener('change',()=>{$('return').min=$('depart').value;if($('return').value<$('depart').value)$('return').value=$('depart').value;syncStayDates();invalidateFlightSearch()});
$('origin').addEventListener('change',invalidateFlightSearch);$('destination').addEventListener('change',invalidateFlightSearch);$('travelers').addEventListener('change',invalidateFlightSearch);
$('nearby-airports').addEventListener('change',invalidateFlightSearch);$('flexible-dates').addEventListener('change',invalidateFlightSearch);$('return').addEventListener('change',()=>{updateTripBudget(currentOffers);syncStayDates();invalidateFlightSearch()});
$('dismiss-notice').addEventListener('click',()=>document.querySelector('.notice').remove());
$('demo-book-cancel').addEventListener('click',()=>$('demo-booking-modal').close());
$('passenger-close').addEventListener('click',()=>$('passenger-details-modal').close());
$('passenger-back').addEventListener('click',()=>$('passenger-details-modal').close());
$('welcome-apply-button').addEventListener('click',()=>{
  if(hasWelcomeOfferBeenUsed()) return;
  try{
    localStorage.setItem(WELCOME_OFFER_KEY,'used');
  }catch(error){}
  renderPassengerTotal(selectedBookingMode, selectedBookingItem);
  showToast('Welcome offer applied: 10% off your first booking.', 'success');
});
$('welcome-remove-button').addEventListener('click',()=>{
  try{
    localStorage.removeItem(WELCOME_OFFER_KEY);
  }catch(error){}
  renderPassengerTotal(selectedBookingMode, selectedBookingItem);
  showToast('Welcome offer removed.', 'info');
});
$('passenger-phone').addEventListener('input',event=>{
  event.target.value=event.target.value.replace(/\D/g,'').slice(0,10);
});
$('passenger-travelers').addEventListener('change',()=>{
  renderTravelerFields(getPassengerCount());
  renderPassengerTotal(selectedBookingMode,selectedBookingItem);
});
$('passenger-form').addEventListener('submit',(event)=>{
  event.preventDefault();
  const passengerNames=getTicketPassengerName();
  const passengerCards=Array.from($('passenger-traveler-list').querySelectorAll('.traveler-detail-card'));
  const phone=$('passenger-phone').value.replace(/\D/g,'');
  const namesComplete=passengerCards.every(card=>card.querySelector('[data-traveler-field="first"]').value.trim()&&card.querySelector('[data-traveler-field="last"]').value.trim());
  if(!namesComplete || phone.length!==10){
    showToast('Enter each traveler’s full name and a 10-digit contact phone number to continue.', 'error');
    return;
  }
  $('passenger-details-modal').close();
  openDemoBooking(selectedBookingMode, selectedBookingItem);
  const bookingLabel = selectedBookingMode === 'combo' ? 'trip' : selectedBookingMode === 'flight' ? 'flight' : 'stay';
  $('demo-booking-result').textContent=`Passengers: ${passengerNames} · Contact: ${$('passenger-email').value}, ${$('passenger-phone').value} · ${bookingLabel} preview ready.`;
});
$('demo-book-confirm').addEventListener('click',()=>{
  if(!requireAuth('payment')) return;
  if(!selectedDemoBooking)return;
  $('demo-booking-modal').close();
  openPaymentModal();
});

$('payment-close').addEventListener('click',()=>$('payment-modal').close());
$('payment-modal').addEventListener('click',(event)=>{
  const paymentButton=event.target.closest('.payment-option');
  if(!paymentButton) return;
  renderPaymentForm(paymentButton.dataset.paymentMethod);
});
$('verify-payment').addEventListener('click',()=>{
  if(!validatePaymentDetails()) return;
  $('payment-modal').close();
  openTicketModal();
});
$('download-ticket').addEventListener('click',downloadTicket);
$('close-ticket').addEventListener('click',()=>$('ticket-modal').close());

document.addEventListener('click',(event)=>{
  const requiresAuth=event.target.closest('[data-requires-auth]');
  if(!requiresAuth) return;
  const isLoginLink=event.target.closest('#topbar-login-link');
  if(isLoginLink) return;
  if(!requireAuth('continue')){
    event.preventDefault();
    event.stopPropagation();
  }
});

document.addEventListener('click',(event)=>{
  const bookButton=event.target.closest('.trip-book-button');
  if(!bookButton) return;
  const mode=bookButton.dataset.bookMode || 'flight';
  if(mode==='combo'){
    const stay=liveHotelResults.find(item=>item.id===selectedHotel) || liveHotelResults[0];
    openPassengerDetails('combo', stay || currentOffers[0]);
    return;
  }
  openPassengerDetails('flight', currentOffers[0] || null);
});

const resultList=$('result-list');
if(resultList){
  resultList.addEventListener('click',event=>{
    const button=event.target.closest('[data-flight-details]');
    if(!button) return;
    if(!requireAuth('view flight details')) return;
    const panel=button.nextElementSibling;
    if(panel){
      panel.hidden=!panel.hidden;
      button.textContent=panel.hidden?'Flight fare details':'Hide fare details';
    }
  });
}

updateTopbarAuth();
showPage(location.hash.slice(1)||'flights',false);
search();
searchPreviewFlights();
