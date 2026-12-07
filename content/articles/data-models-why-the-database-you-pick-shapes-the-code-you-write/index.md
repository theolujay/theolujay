---
title: "Data Models: Why the Database You Pick Shapes the Code You Write"
date: 2026-03-31
summary: "A film page, a cast list, and a trail of Matrix credits show how the same data leads to different code in document, relational, and graph databases."
tags: [databases, data-modeling, software-engineering]
draft: false
---

Most engineers inherit a database without questioning it. When we do get to choose, it's easy to default to what we're used to. That's understandable, and often harmless for a prototype. It's when a simple feature takes three extra database calls that I start to question the choice.

A data model is a blueprint for how we represent facts and the relationships between them. Say we're building a website about films. Let's take the same set of credits and look at it through three models: document, relational, and graph.

## A Three-Model Problem

### Document model

Say you're visiting the site to look up a specific title. You expect to find everything about it right there. For a series, that might mean seasons, episodes, and a cast list for each episode. For a franchise like *The Matrix*, it might mean the films, their release years, and who starred in each one. You could put all of that in a single document.

![A Matrix franchise document nests two films under `main_films`, each with its release year and cast. One read retrieves both.](./document-model.png)

A standalone movie doesn't need a list of seasons, and it doesn't have to have one just because another title does. That's part of the appeal of a document database like MongoDB: the document can take the shape of the page you want to show. When the details are small enough to keep together and you usually read them together, one query does the job.

### Relational model

Now imagine those same actors appear across thousands of films. Which other films has Keanu Reeves appeared in? Which actors have worked with Lana Wachowski across multiple projects? Suddenly the self-contained page isn't quite so convenient. If we copy Keanu's name into every film document, a correction means finding and updating every copy.

In a relational database like PostgreSQL, we could give actors and films their own tables. A third table, `film_cast`, records a different fact: this actor played this role in this film.

![The `actors` and `films` tables connect through `film_cast`, where actor and film IDs pair Keanu Reeves with the role of Neo in two films.](./relational-model.png)

Now we can correct an actor's name in one place. To list Keanu's film titles starting from his name, we can write one query that joins `actors` to `film_cast` and then to `films`. That's what normalization buys us here: the credits still refer to Keanu many times, but none of them needs its own copy of his name.

### Graph model

What if the question isn't about one actor's credits but about the *web* of relationships between them? Keanu acted in *The Matrix*, which the Wachowskis directed. They also produced *The Animatrix*. From there we might follow a composer to another film and see whether one of Keanu's co-stars appeared in it.

![Keanu Reeves acted in The Matrix and The Matrix Reloaded; the Wachowskis directed The Matrix and produced The Animatrix.](./graph-model.png)

In a graph database like Neo4j, the people and films are **nodes**, and the credits are **edges** connecting them. You're asking for a path: start with this person, follow this kind of credit, then see where the next one leads. Relational databases can follow paths too, using joins for known steps or recursive queries for a variable number of steps. A graph model is worth considering when exploring those paths is the point of the application.

Think of X (formerly Twitter): users follow other users, who in turn follow others. “Who do I follow?” and “Who can I reach through the people I follow?” start with the same data but ask quite different questions.

## Relationships Are the Real Decision

A **one-to-many** relationship is much like the way the Matrix franchise has several films. If you usually display the franchise as a whole, embedding its films in a document can be handy. If you mostly work with individual films, each film row could instead carry a foreign key to the franchise. Either can represent the relationship; the difference is what you have to do to read or change it.

![One Matrix franchise branches to three films. A second diagram links those films to one producer, ABC Films, illustrating the cost of copying its name.](./one-to-many.png)

Look at it from the other end and you have **many-to-one**. Say three films each have a field like `"production_company": "ABC Films"`. If ABC Films changes its name to XYZ Lens, you have three records to update. A document database doesn't force you to do that: you could store the company once and reference its ID in each film. Now the rename is cheap, but displaying the company's name alongside the film takes a lookup, either in the database or in your application.

For **many-to-many** relationships, think back to the cast list. A film has many actors and an actor can appear in many films. If you regularly look up both sides, a linking table is a natural fit. That alone doesn't call for a graph; it's when you want to keep following connections beyond the cast list that a graph starts to earn its keep.

## Schema-on-Write vs. Schema-on-Read

Say our `users` table defines `first_name` and `last_name`. If we try to insert a value into a nonexistent `other_name` column, PostgreSQL rejects the statement. That's *schema-on-write*: the database checks the shape before accepting the data.

![PostgreSQL rejects an insert naming an undefined `other_name` column; MongoDB accepts a document with that field when no validator forbids it.](./schema.png)

If a MongoDB collection has no validator for those fields, it can accept the extra field. But the code that displays a user's name still needs to know which fields to read. If it expects `last_name`, it won't find one in that document. That's the practical consequence of *schema-on-read*: you can defer interpreting the shape, but you don't escape having to understand it.

These aren't hard boundaries between models. MongoDB can enforce validation rules on writes, and PostgreSQL can store flexible JSON. The useful question is: if I mistype a field today, what catches it, and when?

## When the Model Fights Back

I was once in charge of a project where I chose MongoDB. From what I initially understood about the project, it seemed like the right fit. A few days into shipping features, though, I kept writing one, two, sometimes three extra calls just to make a change take effect across related records.

![Project timeline: MongoDB seemed like a fit, features shipped, extra calls and edge cases accumulated, and the team migrated while still in development.](./model-mismatch.png)

The more of the schema I wrote in Prisma ORM, the more I kept asking myself, “Aren't we dealing with relational data at this point?” I knew PostgreSQL much better than MongoDB, and I didn't want my own bias to make the decision for me. So I kept trying to make it work. Every time the shape changed, I found myself thinking through another exception for records written the old way.

We were still in development, so there was time to migrate. It wasn't that a relational database would spare us future schema changes. It was that the relationships I kept stitching together in code belonged in the database.

## Let the Data Decide

My takeaway from Martin Kleppmann's *Designing Data-Intensive Applications* is to start with the questions, not the database. Are you fetching a film page, looking up an actor's credits, or following a trail from one collaborator to the next? It's the same set of films. What changes is the work your code has to do to answer the question.
