from flask import Flask, render_template
application = Flask(__name__)

# two decorators, same function
@application.route('/')
@application.route('/index.html')
def index():
    return render_template('index.html', the_title='Lotl Squad Home')

@application.route('/care.html')
def care():
    return render_template('care.html', the_title='Care')

@application.route('/gallery.html')
def gallery():
    return render_template('gallery.html', the_title='Gallery of Axies')

@application.route('/glossary.html')
def glossary():
    return render_template('glossary.html', the_title='Glossary of Terms')

@application.route('/rent.html')
def rent():
    return render_template('rent.html', the_title='Rent')

@application.route('/shop.html')
def shop():
    return render_template('shop.html', the_title='Shop')

if __name__ == '__main__':
    application.run(debug=True)
